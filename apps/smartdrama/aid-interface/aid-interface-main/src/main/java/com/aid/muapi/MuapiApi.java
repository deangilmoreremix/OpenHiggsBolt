package com.aid.muapi;

import com.aid.domain.vo.AiModelConfigVo;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.ConnectException;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpConnectTimeoutException;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The two MuAPI calls: POST /{model} returns a request_id, GET /predictions/{id}/result polls it.
 * Nothing here retries, follows redirects, or lets the key appear in returned text.
 */
@Slf4j
@Component
public class MuapiApi {
    private static final Pattern SEGMENT = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._\\-]{0,127}");
    private static final int BODY_LIMIT = 4000;
    private final ObjectMapper json = new ObjectMapper();
    private final boolean allowLoopbackHttp;
    private final HttpClient http;

    public MuapiApi(@Value("${aid.muapi.allow-loopback-http:${MUAPI_ALLOW_LOOPBACK_HTTP:false}}") boolean allowLoopbackHttp) {
        this.allowLoopbackHttp = allowLoopbackHttp;
        HttpClient.Builder builder = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .followRedirects(HttpClient.Redirect.NEVER).connectTimeout(Duration.ofSeconds(15));
        if (ProxySelector.getDefault() != null) builder.proxy(ProxySelector.getDefault());
        this.http = builder.build();
    }

    /** Result of a submit call. Exactly one of the three outcomes applies. */
    public record Submission(Outcome outcome, String requestId, int status, String body, String message) { }

    public enum Outcome { ACCEPTED, NOT_SENT, HTTP_ERROR, UNKNOWN }

    /** Result of a poll. {@code status} is null when the poll itself failed. */
    public record Prediction(String status, List<String> outputs, String error, String body) {
        public boolean readable() { return status != null; }
        public boolean succeeded() { return "completed".equals(status); }
        public boolean failed() { return "failed".equals(status) || "cancelled".equals(status); }
    }

    public Submission submit(AiModelConfigVo config, String model, Map<String, Object> payload) {
        HttpRequest request;
        try {
            request = authorized(config, segment(model)).timeout(Duration.ofSeconds(90))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload))).build();
        } catch (IOException | IllegalArgumentException | IllegalStateException invalid) {
            return new Submission(Outcome.NOT_SENT, null, 0, null, invalid.getMessage());
        }
        HttpResponse<String> response;
        try {
            response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (ConnectException | HttpConnectTimeoutException unreachable) {
            return new Submission(Outcome.NOT_SENT, null, 0, null, "无法连接 MuAPI");
        } catch (IOException lost) {
            return new Submission(Outcome.UNKNOWN, null, 0, null,
                    "MuAPI 未确认该请求。任务可能仍在执行并已计费，因此未重复发送");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return new Submission(Outcome.UNKNOWN, null, 0, null, "MuAPI 请求已中断");
        }
        int status = response.statusCode();
        String body = clean(config, response.body());
        if (status >= 300) {
            return new Submission(Outcome.HTTP_ERROR, null, status, body, describe(status));
        }
        JsonNode root = tree(response.body());
        String id = root == null ? "" : root.path("request_id").asText(root.path("id").asText(""));
        if (status >= 200 && SEGMENT.matcher(id).matches()) {
            return new Submission(Outcome.ACCEPTED, id, status, body, null);
        }
        return new Submission(Outcome.UNKNOWN, null, status, body, "MuAPI 未返回请求编号");
    }

    /** MuAPI's price for a request, as the JSON it returned, or null. Never creates a generation. */
    public JsonNode estimate(AiModelConfigVo config, String model, Map<String, Object> payload) {
        try {
            HttpRequest request = authorized(config, "models/" + segment(model) + "/estimate-cost")
                    .timeout(Duration.ofSeconds(20)).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload))).build();
            HttpResponse<String> response = http.send(request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return response.statusCode() / 100 == 2 ? tree(clean(config, response.body())) : null;
        } catch (IOException | IllegalArgumentException | IllegalStateException failure) {
            return null;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /** The number in MuAPI's estimate answer, or null. Nothing is guessed. */
    public static String cost(JsonNode price) {
        if (price == null) return null;
        if (price.isValueNode()) return price.isNull() ? null : price.asText();
        for (String name : List.of("cost", "estimated_cost", "estimate", "price", "amount", "total", "usd")) {
            if (price.hasNonNull(name) && price.get(name).isValueNode()) return price.get(name).asText();
        }
        return price.has("data") ? cost(price.get("data")) : null;
    }

    public Prediction poll(AiModelConfigVo config, String requestId) {
        try {
            HttpRequest request = authorized(config, "predictions/" + segment(requestId) + "/result")
                    .timeout(Duration.ofSeconds(30)).GET().build();
            HttpResponse<String> response = http.send(request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            String body = clean(config, response.body());
            JsonNode root = response.statusCode() == 200 ? tree(response.body()) : null;
            String status = root == null ? "" : root.path("status").asText("");
            if (status.isBlank()) {
                return new Prediction(null, List.of(), describe(response.statusCode()), body);
            }
            List<String> outputs = new ArrayList<>();
            for (JsonNode item : root.path("outputs")) {
                if (item.isTextual() && !item.asText().isBlank()) outputs.add(item.asText());
            }
            JsonNode error = root.path("error");
            String message = error.isTextual() ? error.asText() : error.path("message").asText("");
            return new Prediction(status.toLowerCase(java.util.Locale.ROOT), outputs, clean(config, message), body);
        } catch (IOException | IllegalArgumentException | IllegalStateException failure) {
            return new Prediction(null, List.of(), "MuAPI status check failed", null);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return new Prediction(null, List.of(), "MuAPI status check was interrupted", null);
        }
    }

    private HttpRequest.Builder authorized(AiModelConfigVo config, String path) {
        String key = config.getApiKey();
        if (key == null || key.isBlank()) throw new IllegalStateException(Muapi.NO_KEY_MESSAGE);
        return HttpRequest.newBuilder(endpoint(config.getBaseUrl(), path)).header("x-api-key", key);
    }

    /** HTTPS only. Plain HTTP is accepted solely for a loopback address when explicitly enabled (tests). */
    URI endpoint(String baseUrl, String path) {
        URI uri = URI.create(baseUrl.replaceAll("/+$", "") + "/" + path);
        String host = uri.getHost();
        boolean secure = "https".equalsIgnoreCase(uri.getScheme());
        boolean loopback = allowLoopbackHttp && "http".equalsIgnoreCase(uri.getScheme())
                && ("127.0.0.1".equals(host) || "localhost".equals(host));
        if (host == null || uri.getUserInfo() != null || !(secure || loopback)) {
            throw new IllegalStateException("MuAPI 地址必须是 https 链接");
        }
        return uri;
    }

    private static String segment(String value) {
        if (value == null || !SEGMENT.matcher(value).matches()) {
            throw new IllegalArgumentException("MuAPI 标识无效");
        }
        return value;
    }

    private static String clean(AiModelConfigVo config, String text) {
        if (text == null) return "";
        String key = config.getApiKey();
        String safe = key == null || key.isBlank() ? text : text.replace(key, "[filtered]");
        return safe.length() > BODY_LIMIT ? safe.substring(0, BODY_LIMIT) : safe;
    }

    private JsonNode tree(String body) {
        try {
            return body == null ? null : json.readTree(body);
        } catch (IOException notJson) {
            return null;
        }
    }

    private static String describe(int status) {
        return switch (status) {
            case 401, 403 -> "MuAPI 拒绝了您的 API Key";
            case 402 -> "您的 MuAPI 账户余额不足";
            case 429 -> "MuAPI 请求过于频繁，请稍后再试";
            default -> "MuAPI 返回 HTTP " + status;
        };
    }
}
