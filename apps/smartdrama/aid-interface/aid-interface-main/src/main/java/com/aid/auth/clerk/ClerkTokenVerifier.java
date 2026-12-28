package com.aid.auth.clerk;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.aid.common.exception.ServiceException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Verifies Clerk session tokens (RS256 only) against each instance's JWKS, and applies the paid-access rule.
 * Everything that cannot be checked is refused.
 */
@Slf4j
@Component
public class ClerkTokenVerifier {

    static final String CLERK_API = "https://api.clerk.com/v1";
    private static final long SKEW_SECONDS = 5;
    private static final long JWKS_TTL_MS = 3_600_000;
    private static final long JWKS_RETRY_MS = 60_000;

    /** GET returning the body of a 200 response; throws otherwise. */
    public interface HttpGet {
        String get(String url, String bearer) throws Exception;
    }

    /** A verified identity. */
    public record Identity(ClerkInstance instance, String userId, JSONObject claims) {
    }

    private record Keys(Map<String, PublicKey> byId, long fetchedAt, long triedAt) {
    }

    private final ClerkSettings settings;
    private final HttpGet http;
    private final Clock clock;
    private final Map<String, Keys> cache = new ConcurrentHashMap<>();

    @Autowired
    public ClerkTokenVerifier(ClerkSettings settings) {
        this(settings, defaultHttp(), Clock.systemUTC());
    }

    ClerkTokenVerifier(ClerkSettings settings, HttpGet http, Clock clock) {
        this.settings = settings;
        this.http = http;
        this.clock = clock;
    }

    public Identity verify(String token) {
        try {
            String[] parts = token.split("\\.", -1);
            if (parts.length != 3 || token.length() > 16_384) {
                throw invalid("malformed");
            }
            JSONObject header = decode(parts[0]);
            JSONObject claims = decode(parts[1]);
            if (!"RS256".equals(header.getString("alg"))) {
                throw invalid("algorithm");
            }
            // The unverified issuer only selects among configured instances; it is never fetched from.
            String issuer = claims.getString("iss");
            ClerkInstance instance = settings.getInstances().stream()
                    .filter(i -> i.issuer().equals(issuer))
                    .findFirst()
                    .orElseThrow(() -> invalid("issuer"));
            PublicKey key = key(instance, header.getString("kid"));
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initVerify(key);
            signature.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
            if (!signature.verify(Base64.getUrlDecoder().decode(parts[2]))) {
                throw invalid("signature");
            }
            long now = clock.instant().getEpochSecond();
            Long exp = claims.getLong("exp");
            Long nbf = claims.getLong("nbf");
            if (exp == null || exp + SKEW_SECONDS <= now) {
                throw invalid("expired");
            }
            if (nbf != null && nbf - SKEW_SECONDS > now) {
                throw invalid("not yet valid");
            }
            String azp = claims.getString("azp");
            if (azp == null || !instance.origins().contains(azp)) {
                throw invalid("authorized party");
            }
            String userId = claims.getString("sub");
            // Session tokens carry sid; "pending" means sign-in is not complete.
            if (userId == null || userId.isBlank() || claims.getString("sid") == null
                    || "pending".equals(claims.getString("sts"))) {
                throw invalid("not a completed session");
            }
            return new Identity(instance, userId, claims);
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw invalid(e.getClass().getSimpleName());
        }
    }

    /**
     * The SmartVideo rule: the Billing feature in the token's {@code fea} claim, or
     * {@code public_metadata.legacy_access === true}.
     */
    public void requireAccess(Identity identity) {
        ClerkInstance instance = identity.instance();
        if (!instance.requirePaid() || hasFeature(identity.claims().get("fea"), instance.paidFeature())) {
            return;
        }
        if (instance.secretKey().isEmpty()) {
            log.warn("No secretKey for {}: legacy_access cannot be checked, refusing", instance.issuer());
            throw new ServiceException("需要完整访问权限", 403);
        }
        boolean legacy;
        try {
            JSONObject user = JSON.parseObject(http.get(CLERK_API + "/users/"
                    + java.net.URLEncoder.encode(identity.userId(), StandardCharsets.UTF_8), instance.secretKey()));
            JSONObject metadata = user.getJSONObject("public_metadata");
            legacy = metadata != null && Boolean.TRUE.equals(metadata.get("legacy_access"));
        } catch (Exception e) {
            log.warn("Clerk purchase lookup failed for {}: {}", instance.issuer(), e.getClass().getSimpleName());
            throw new ServiceException("暂时无法核验购买记录，请稍后重试", 503);
        }
        if (!legacy) {
            throw new ServiceException("需要完整访问权限", 403);
        }
    }

    private static boolean hasFeature(Object claim, String feature) {
        Iterable<?> entries = claim instanceof JSONArray array ? array
                : claim instanceof String s ? java.util.List.of(s.split(",")) : java.util.List.of();
        for (Object entry : entries) {
            if (String.valueOf(entry).trim().replaceFirst("^[a-z]+:", "").equals(feature)) {
                return true;
            }
        }
        return false;
    }

    private synchronized PublicKey key(ClerkInstance instance, String kid) {
        long now = clock.millis();
        Keys keys = cache.get(instance.issuer());
        boolean stale = keys == null || now - keys.fetchedAt() >= JWKS_TTL_MS || !keys.byId().containsKey(kid);
        if (stale && (keys == null || now - keys.triedAt() >= JWKS_RETRY_MS)) {
            try {
                keys = new Keys(fetch(instance), now, now);
            } catch (Exception e) {
                log.warn("JWKS fetch failed for {}: {}", instance.issuer(), e.getClass().getSimpleName());
                // Keep any keys already held; do not hammer the endpoint.
                keys = keys == null ? new Keys(Map.of(), 0, now) : new Keys(keys.byId(), keys.fetchedAt(), now);
            }
            cache.put(instance.issuer(), keys);
        }
        PublicKey key = kid == null || keys == null ? null : keys.byId().get(kid);
        if (key == null) {
            throw invalid("unknown signing key");
        }
        return key;
    }

    private Map<String, PublicKey> fetch(ClerkInstance instance) throws Exception {
        JSONObject jwks = JSON.parseObject(http.get(instance.issuer() + "/.well-known/jwks.json", null));
        Map<String, PublicKey> result = new HashMap<>();
        KeyFactory factory = KeyFactory.getInstance("RSA");
        JSONArray keys = jwks.getJSONArray("keys");
        for (int i = 0; i < keys.size(); i++) {
            JSONObject k = keys.getJSONObject(i);
            if (!"RSA".equals(k.getString("kty"))) {
                continue;
            }
            Base64.Decoder b64 = Base64.getUrlDecoder();
            result.put(k.getString("kid"), factory.generatePublic(new RSAPublicKeySpec(
                    new BigInteger(1, b64.decode(k.getString("n"))),
                    new BigInteger(1, b64.decode(k.getString("e"))))));
        }
        return result;
    }

    private static JSONObject decode(String part) {
        return JSON.parseObject(new String(Base64.getUrlDecoder().decode(part), StandardCharsets.UTF_8));
    }

    private static ServiceException invalid(String reason) {
        log.info("Clerk token refused: {}", reason);
        return new ServiceException("登录状态验证失败", 401);
    }

    private static HttpGet defaultHttp() {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        return (url, bearer) -> {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5));
            if (bearer != null) {
                request.header("Authorization", "Bearer " + bearer);
            }
            HttpResponse<String> response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new IllegalStateException("HTTP " + response.statusCode());
            }
            return response.body();
        };
    }
}
