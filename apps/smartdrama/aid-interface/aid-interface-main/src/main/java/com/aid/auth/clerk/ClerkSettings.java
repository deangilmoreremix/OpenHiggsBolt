package com.aid.auth.clerk;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Clerk sign-in settings, from the environment (see deploy/CLERK_SIGN_IN.md).
 * A bad instance list leaves no trusted instance: nobody can sign in, and the password/SMS
 * endpoints stay closed.
 */
@Slf4j
@Component
public class ClerkSettings {

    /** Where the known sites return a user's own MuAPI key; {@code muapiKeyUrl} overrides. */
    private static final Map<String, String> SITE_KEY_URLS = Map.of(
            "https://clerk.smartvid.app", "https://smartvid.app/.netlify/functions/user-api-keys",
            "https://clerk.go.smartvid.app", "https://go.smartvid.app/api/auth/muapi-key");

    private final boolean enabled;
    private final List<ClerkInstance> instances;
    private final int sessionMaxMinutes;

    public ClerkSettings(@Value("${aid.clerk.enabled:${AID_CLERK_ENABLED:true}}") boolean enabled,
                         @Value("${aid.clerk.instances:}") String instancesJson,
                         @Value("${aid.clerk.session-max-minutes:60}") int sessionMaxMinutes) {
        this.enabled = enabled;
        this.sessionMaxMinutes = Math.max(5, sessionMaxMinutes);
        List<ClerkInstance> parsed = List.of();
        if (enabled) {
            try {
                parsed = parse(instancesJson);
            } catch (RuntimeException e) {
                // The message is ours or a parser position; the value itself holds secrets and is not logged.
                log.error("AID_CLERK_INSTANCES is invalid, Clerk sign-in will refuse everyone: {}",
                        e instanceof IllegalArgumentException ? e.getMessage() : "not valid JSON");
            }
        }
        this.instances = parsed;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public List<ClerkInstance> getInstances() {
        return instances;
    }

    public int getSessionMaxMinutes() {
        return sessionMaxMinutes;
    }

    public static List<ClerkInstance> parse(String json) {
        JSONArray array = JSON.parseArray(json);
        require(array != null && !array.isEmpty(), "expected a non-empty JSON array");
        List<ClerkInstance> result = new ArrayList<>();
        for (int i = 0; i < array.size(); i++) {
            JSONObject o = array.getJSONObject(i);
            List<String> origins = new ArrayList<>();
            JSONArray list = o.getJSONArray("origins");
            require(list != null && !list.isEmpty(), "origins is required");
            for (int j = 0; j < list.size(); j++) {
                origins.add(webUrl(trimSlash(list.getString(j)), "origins"));
            }
            String rule = text(o, "paidRule", "feature");
            require(rule.equals("feature") || rule.equals("any-signed-in"),
                    "paidRule must be feature or any-signed-in");
            String key = text(o, "publishableKey", "");
            require(key.startsWith("pk_"), "publishableKey must start with pk_");
            String upgradeUrl = text(o, "upgradeUrl", "");
            String issuer = webUrl(trimSlash(text(o, "issuer", "")), "issuer");
            String muapiKeyUrl = text(o, "muapiKeyUrl", SITE_KEY_URLS.getOrDefault(issuer, ""));
            result.add(new ClerkInstance(
                    issuer,
                    key,
                    webUrl(text(o, "signInUrl", ""), "signInUrl"),
                    upgradeUrl.isEmpty() ? "" : webUrl(upgradeUrl, "upgradeUrl"),
                    List.copyOf(origins),
                    rule.equals("feature"),
                    text(o, "paidFeature", "smartvideo_full_access"),
                    text(o, "secretKey", ""),
                    muapiKeyUrl.isEmpty() ? "" : webUrl(muapiKeyUrl, "muapiKeyUrl")));
        }
        require(result.stream().map(ClerkInstance::issuer).distinct().count() == result.size(),
                "issuers must be unique");
        return List.copyOf(result);
    }

    private static String text(JSONObject o, String key, String fallback) {
        String value = o.getString(key);
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static String trimSlash(String value) {
        return value == null ? "" : value.trim().replaceAll("/+$", "");
    }

    /** https only; plain http is accepted for localhost development. */
    private static String webUrl(String value, String name) {
        URI uri = URI.create(value);
        boolean local = "localhost".equals(uri.getHost()) || "127.0.0.1".equals(uri.getHost());
        require(uri.getHost() != null
                        && ("https".equals(uri.getScheme()) || (local && "http".equals(uri.getScheme()))),
                name + " must be an https URL");
        return value;
    }

    private static void require(boolean ok, String message) {
        if (!ok) {
            throw new IllegalArgumentException(message);
        }
    }
}
