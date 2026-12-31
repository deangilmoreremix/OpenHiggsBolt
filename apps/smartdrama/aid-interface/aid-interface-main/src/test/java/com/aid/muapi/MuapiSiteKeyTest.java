package com.aid.muapi;

import com.aid.aid.mapper.AidUserSocialMapper;
import com.aid.auth.clerk.ClerkInstance;
import com.aid.auth.clerk.ClerkSettings;
import com.aid.auth.clerk.ClerkTokenVerifier;
import com.aid.muapi.mapper.AidUserMuapiKeyMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** A local server stands in for the host site; no real Clerk, site or key is used. */
class MuapiSiteKeyTest {

    private static final long USER = 7L;
    private final Map<Long, AidUserMuapiKey> rows = new HashMap<>();
    private final List<String> requests = new ArrayList<>();
    private final ClerkTokenVerifier verifier = mock(ClerkTokenVerifier.class);
    private final AidUserSocialMapper socials = mock(AidUserSocialMapper.class);
    private HttpServer site;
    private volatile int status = 200;
    private volatile String body = "{}";
    private MuapiKeyService keys;
    private MuapiSiteKey siteKey;

    @BeforeEach
    void start() throws Exception {
        site = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        site.createContext("/", exchange -> {
            requests.add(exchange.getRequestURI().getPath() + " " + exchange.getRequestHeaders().getFirst("Authorization"));
            if (status == 302) exchange.getResponseHeaders().set("Location", "/elsewhere");
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        site.start();

        AidUserMuapiKeyMapper mapper = mock(AidUserMuapiKeyMapper.class);
        when(mapper.selectById(any())).thenAnswer(i -> rows.get((Long) i.getArgument(0)));
        when(mapper.updateById(any(AidUserMuapiKey.class))).thenAnswer(i -> {
            AidUserMuapiKey row = i.getArgument(0);
            return rows.replace(row.getUserId(), row) == null ? 0 : 1;
        });
        when(mapper.insert(any(AidUserMuapiKey.class))).thenAnswer(i -> {
            AidUserMuapiKey row = i.getArgument(0);
            rows.put(row.getUserId(), row);
            return 1;
        });
        when(mapper.deleteById(any(Long.class))).thenAnswer(i -> rows.remove((Long) i.getArgument(0)) == null ? 0 : 1);
        keys = new MuapiKeyService(mapper, "0123456789012345678901234567890123", "https://api.muapi.ai/api/v1");

        String url = "http://127.0.0.1:" + site.getAddress().getPort() + "/key";
        ClerkInstance instance = ClerkSettings.parse("[{\"issuer\":\"https://clerk.one.example\",\"publishableKey\":\"pk_test_x\","
                + "\"signInUrl\":\"https://one.example/sign-in\",\"origins\":[\"https://studio.one.example\"],"
                + "\"muapiKeyUrl\":\"" + url + "\"}]").get(0);
        when(verifier.verify("tok")).thenReturn(new ClerkTokenVerifier.Identity(instance, "user_1", null));
        com.aid.aid.domain.AidUserSocial social = new com.aid.aid.domain.AidUserSocial();
        social.setUserId(USER);
        when(socials.selectOne(any())).thenReturn(social);
        siteKey = new MuapiSiteKey(verifier, socials, keys);
    }

    @AfterEach
    void stop() {
        site.stop(0);
    }

    private String stored() {
        var config = new com.aid.domain.vo.AiModelConfigVo();
        keys.applyConnection(config, USER, false);
        return config.getApiKey();
    }

    @Test
    void siteKeyIsFetchedWithTheSessionTokenAndWinsOverAManualOne() {
        keys.save(USER, "manual-key-123");
        body = "{\"key\":\"go-site-key-1\"}";
        siteKey.sync("tok", USER);
        assertEquals("go-site-key-1", stored());
        assertTrue(keys.fromSite(USER));
        assertEquals(List.of("/key Bearer tok"), requests);

        body = "{\"available\":true,\"keys\":{\"muapi\":\"smartvid-key-2\"},\"unreadable\":[]}";
        siteKey.sync("tok", null);
        assertEquals("smartvid-key-2", stored());
    }

    @Test
    void removalOnTheSiteRemovesOnlyASiteKey() {
        keys.save(USER, "manual-key-123");
        body = "{\"key\":null}";
        siteKey.sync("tok", USER);
        assertEquals("manual-key-123", stored());
        assertFalse(keys.fromSite(USER));

        body = "{\"key\":\"go-site-key-1\"}";
        siteKey.sync("tok", USER);
        body = "{\"available\":true,\"keys\":{},\"unreadable\":[]}";
        siteKey.sync("tok", USER);
        assertNull(stored());
    }

    @Test
    void anUnknownAnswerKeepsTheStoredKeyAndRedirectsAreNotFollowed() {
        body = "{\"key\":\"go-site-key-1\"}";
        siteKey.sync("tok", USER);
        for (String unknown : new String[]{"{\"available\":false,\"keys\":{}}",
                "{\"available\":true,\"keys\":{},\"unreadable\":[\"muapi\"]}", "{}", "not json"}) {
            body = unknown;
            siteKey.sync("tok", USER);
            assertEquals("go-site-key-1", stored(), unknown);
        }
        body = "{\"key\":null}";
        for (int failure : new int[]{302, 401, 500}) {
            status = failure;
            requests.clear();
            siteKey.sync("tok", USER);
            assertEquals("go-site-key-1", stored());
            assertEquals(1, requests.size());
        }
    }

    @Test
    void anotherUsersTokenChangesNothing() {
        body = "{\"key\":\"go-site-key-1\"}";
        siteKey.sync("tok", USER + 1);
        assertTrue(rows.isEmpty());
        assertTrue(requests.isEmpty());
    }

    @Test
    void knownIssuersHaveABuiltInSiteAddress() {
        var instances = ClerkSettings.parse("""
                [{"issuer":"https://clerk.smartvid.app","publishableKey":"pk_live_x","signInUrl":"https://smartvid.app/signin","origins":["https://a.smartvid.app"]},
                 {"issuer":"https://clerk.go.smartvid.app","publishableKey":"pk_live_y","signInUrl":"https://go.smartvid.app/sign-in","origins":["https://a.go.smartvid.app"]}]
                """);
        assertEquals("https://smartvid.app/.netlify/functions/user-api-keys", instances.get(0).muapiKeyUrl());
        assertEquals("https://go.smartvid.app/api/auth/muapi-key", instances.get(1).muapiKeyUrl());
    }
}
