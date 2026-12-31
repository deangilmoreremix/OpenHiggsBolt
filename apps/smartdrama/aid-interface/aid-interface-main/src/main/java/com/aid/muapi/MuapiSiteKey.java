package com.aid.muapi;

import com.aid.aid.domain.AidUserSocial;
import com.aid.aid.mapper.AidUserSocialMapper;
import com.aid.auth.clerk.ClerkTokenVerifier;
import com.aid.auth.strategy.impl.ClerkLoginStrategy;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Copies the MuAPI key a user saved on their own site, read with that user's Clerk session token. The address
 * comes from the configuration of the token's issuer, never from the client, and redirects are not followed.
 * Only a clear answer changes anything: a failed or unreadable lookup keeps what is stored.
 */
@Slf4j
@Component
public class MuapiSiteKey {

    private final ClerkTokenVerifier verifier;
    private final AidUserSocialMapper socials;
    private final MuapiKeyService keys;
    private final HttpClient http = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    public MuapiSiteKey(ClerkTokenVerifier verifier, AidUserSocialMapper socials, MuapiKeyService keys) {
        this.verifier = verifier;
        this.socials = socials;
        this.keys = keys;
    }

    /**
     * @param expectedUserId the signed-in account the token must belong to, or null right after sign-in
     */
    public void sync(String clerkToken, Long expectedUserId) {
        try {
            ClerkTokenVerifier.Identity identity = verifier.verify(clerkToken);
            String url = identity.instance().muapiKeyUrl();
            AidUserSocial social = socials.selectOne(Wrappers.<AidUserSocial>lambdaQuery()
                    .eq(AidUserSocial::getPlatformSource, ClerkLoginStrategy.TYPE)
                    .eq(AidUserSocial::getOpenid, identity.instance().issuer() + "|" + identity.userId()));
            if (url.isEmpty() || social == null
                    || (expectedUserId != null && !expectedUserId.equals(social.getUserId()))) {
                return;
            }
            HttpResponse<String> response = http.send(HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(5))
                    .header("Authorization", "Bearer " + clerkToken)
                    .build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("MuAPI key lookup on the site answered HTTP {}", response.statusCode());
                return;
            }
            apply(social.getUserId(), JSON.parseObject(response.body()));
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (Exception failure) {
            // Only the type: a parser message could quote the body, which holds the key.
            log.warn("MuAPI key lookup on the site failed: {}", failure.getClass().getSimpleName());
        }
    }

    /** go.smartvid.app answers {key}; smartvid.app answers {available, keys: {muapi}, unreadable}. */
    private void apply(long userId, JSONObject body) {
        JSONObject map = body.getJSONObject("keys");
        String key;
        if (map != null) {
            JSONArray unreadable = body.getJSONArray("unreadable");
            if (Boolean.FALSE.equals(body.getBoolean("available"))
                    || (unreadable != null && unreadable.contains("muapi"))) {
                return;
            }
            key = map.getString("muapi");
        } else if (body.containsKey("key")) {
            key = body.getString("key");
        } else {
            return;
        }
        if (key == null || key.isBlank()) {
            keys.removeFromSite(userId);
        } else {
            keys.saveFromSite(userId, key);
        }
    }
}
