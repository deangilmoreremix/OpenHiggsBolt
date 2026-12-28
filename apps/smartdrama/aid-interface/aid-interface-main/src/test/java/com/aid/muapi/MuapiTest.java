package com.aid.muapi;

import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;
import com.aid.media.dto.MediaImageGenerateRequest;
import com.aid.media.dto.MediaTextGenerateRequest;
import com.aid.media.dto.MediaVideoGenerateRequest;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.provider.impl.MuapiAudioProviderClient;
import com.aid.media.provider.impl.MuapiImageProviderClient;
import com.aid.media.provider.impl.MuapiTextProviderClient;
import com.aid.media.provider.impl.MuapiVideoProviderClient;
import com.aid.muapi.mapper.AidUserMuapiKeyMapper;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MuapiTest {
    private static final String SECRET = "test-secret-test-secret-test-secret";
    private static final String KEY = "mu-test-key-0123456789";

    private HttpServer server;
    private final List<String> requests = new ArrayList<>();
    private final List<String> keys = new ArrayList<>();
    private final List<JSONObject> bodies = new ArrayList<>();
    private int submitStatus = 200;
    private String submitBody = "{\"request_id\":\"req-1\"}";
    private String resultBody = "{\"status\":\"completed\",\"outputs\":[\"https://cdn.example/out.png\"]}";
    private final MuapiApi api = new MuapiApi(true);

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            requests.add(exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath());
            keys.add(exchange.getRequestHeaders().getFirst("x-api-key"));
            boolean post = "POST".equals(exchange.getRequestMethod());
            if (post) bodies.add(JSON.parseObject(exchange.getRequestBody().readAllBytes()));
            byte[] out = (post ? submitBody : resultBody).getBytes(StandardCharsets.UTF_8);
            if (post && submitStatus == 302) exchange.getResponseHeaders().add("Location", "/elsewhere");
            exchange.sendResponseHeaders(post ? submitStatus : 200, out.length);
            exchange.getResponseBody().write(out);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private AiModelConfigVo config(String model) {
        AiModelConfigVo config = new AiModelConfigVo();
        config.setProviderCode("muapi");
        config.setRealModelCode(model);
        config.setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort() + "/api/v1");
        config.setApiKey(KEY);
        return config;
    }

    @Test
    void encryptionIsBoundToUserAndDetectsTampering() {
        MuapiKeyCipher cipher = new MuapiKeyCipher(SECRET);
        String sealed = cipher.encrypt(7, KEY);
        assertFalse(sealed.contains(KEY));
        assertNotEquals(sealed, cipher.encrypt(7, KEY));
        assertEquals(KEY, cipher.decrypt(7, sealed));
        assertThrows(RuntimeException.class, () -> cipher.decrypt(8, sealed));
        char last = sealed.charAt(sealed.length() - 4);
        String tampered = sealed.substring(0, sealed.length() - 4) + (last == 'A' ? 'B' : 'A')
                + sealed.substring(sealed.length() - 3);
        assertThrows(RuntimeException.class, () -> cipher.decrypt(7, tampered));
        assertThrows(RuntimeException.class, () -> new MuapiKeyCipher("short").encrypt(7, KEY));
    }

    @Test
    void connectionUsesOnlyTheUsersOwnKeyAndConfiguredAddress() {
        AidUserMuapiKeyMapper mapper = mock(AidUserMuapiKeyMapper.class);
        MuapiKeyService service = new MuapiKeyService(mapper, SECRET, "https://api.muapi.ai/api/v1");
        service.save(7, "  " + KEY + " ");
        ArgumentCaptor<AidUserMuapiKey> saved = ArgumentCaptor.forClass(AidUserMuapiKey.class);
        verify(mapper).insert(saved.capture());
        assertFalse(saved.getValue().getKeyCipher().contains(KEY));
        when(mapper.selectById(7L)).thenReturn(saved.getValue());

        AiModelConfigVo config = new AiModelConfigVo();
        config.setApiKey("administrator-key");
        config.setBaseUrl("https://evil.example");
        service.applyConnection(config, 7L, false);
        assertEquals(KEY, config.getApiKey());
        assertEquals("https://api.muapi.ai/api/v1", config.getBaseUrl());

        for (Long user : new Long[] {8L, null}) {
            config.setApiKey("administrator-key");
            service.applyConnection(config, user, false);
            assertNull(config.getApiKey());
        }
        service.applyConnection(config, 7L, true);
        assertNull(config.getApiKey());
        assertThrows(RuntimeException.class, () -> service.save(7, "has spaces in it"));
    }

    @Test
    void billingIsZeroedForMuapiOnly() {
        AiModelConfigVo config = config("x");
        config.setBillingMode("SKU");
        config.setBillingRuleJson("{}");
        config.setCostCredits(java.math.BigDecimal.TEN);
        Muapi.makeFree(config);
        assertTrue(config.getIsFree());
        assertEquals(0, config.getCostCredits().signum());
        assertNull(config.getBillingRuleJson());
        config.setProviderCode("other");
        config.setCostCredits(java.math.BigDecimal.TEN);
        Muapi.makeFree(config);
        assertEquals(java.math.BigDecimal.TEN, config.getCostCredits());
    }

    @Test
    void imageSubmitsAndPolls() {
        MuapiImageProviderClient client = new MuapiImageProviderClient(api, null);
        MediaImageGenerateRequest request = new MediaImageGenerateRequest();
        request.setPrompt("a fox");
        request.setSize("1K");
        request.setOptions(Map.of("aspectRatio", "9:16", "referenceImages", List.of("https://img.example/a.png")));
        ProviderSubmitResult submitted = client.submit(config("nano-banana-2-edit"), request);
        assertEquals("req-1", submitted.getProviderTaskId());
        assertEquals("POST /api/v1/nano-banana-2-edit", requests.get(0));
        assertEquals(KEY, keys.get(0));
        assertEquals("9:16", bodies.get(0).getString("aspect_ratio"));
        assertEquals("1k", bodies.get(0).getString("resolution"));
        assertEquals(1, bodies.get(0).getJSONArray("images_list").size());

        ProviderTaskResult done = client.query(config("nano-banana-2-edit"), "req-1");
        assertEquals("GET /api/v1/predictions/req-1/result", requests.get(1));
        assertEquals("SUCCEEDED", done.getStatus());
        assertEquals("https://cdn.example/out.png", done.getResultUrl());
        assertTrue(done.getTerminalConfirmed());
    }

    @Test
    void videoSendsFirstAndLastFrame() {
        MediaVideoGenerateRequest request = new MediaVideoGenerateRequest();
        request.setPrompt("pan");
        request.setImageUrl("https://img.example/first.png");
        request.setDurationSeconds(8);
        request.setOptions(Map.of("lastFrameImageUrl", "https://img.example/last.png"));
        new MuapiVideoProviderClient(api).submit(config("seedance-2-vip-image-to-video"), request);
        assertEquals(List.of("https://img.example/first.png", "https://img.example/last.png"),
                bodies.get(0).getJSONArray("images_list"));
        assertEquals(8, bodies.get(0).getIntValue("duration"));

        assertThrows(RuntimeException.class,
                () -> new MuapiVideoProviderClient(api).submit(config("kling-v2.1-master-i2v"), request));
        assertEquals(1, requests.size(), "an invalid request must not be sent");
    }

    @Test
    void lipSyncAndUpscalesSendOnlyTheirSources() {
        MediaVideoGenerateRequest lipSync = new MediaVideoGenerateRequest();
        lipSync.setOptions(Map.of("video_url", "https://v.example/a.mp4", "audio_url", "https://v.example/a.wav"));
        new MuapiVideoProviderClient(api).submit(config("sync-lipsync"), lipSync);
        assertEquals(Map.of("video_url", "https://v.example/a.mp4", "audio_url", "https://v.example/a.wav"),
                bodies.get(0));

        MediaVideoGenerateRequest upscale = new MediaVideoGenerateRequest();
        upscale.setOptions(Map.of("referenceVideos", List.of("https://v.example/a.mp4"), "targetResolution", "1080p"));
        new MuapiVideoProviderClient(api).submit(config("ai-video-upscaler"), upscale);
        assertEquals(Map.of("video_url", "https://v.example/a.mp4"), bodies.get(1));

        MediaImageGenerateRequest image = new MediaImageGenerateRequest();
        image.setOptions(Map.of("referenceImages", List.of("https://v.example/a.png"), "resolution", "4K"));
        new MuapiImageProviderClient(api, null).submit(config("seedvr2-image-upscale"), image);
        assertEquals(Map.of("image_url", "https://v.example/a.png", "resolution", "4k"), bodies.get(2));

        lipSync.setOptions(Map.of("video_url", "/profile/a.mp4", "audio_url", "https://v.example/a.wav"));
        assertThrows(RuntimeException.class,
                () -> new MuapiVideoProviderClient(api).submit(config("sync-lipsync"), lipSync));
        assertEquals(3, requests.size(), "an invalid request must not be sent");
    }

    @Test
    void multiReferenceSendsEveryImageWithRewrittenPlaceholders() {
        MediaVideoGenerateRequest request = new MediaVideoGenerateRequest();
        request.setPrompt("@图片1 waves at @图片2");
        request.setImageUrl("https://v.example/b.png");
        request.setDurationSeconds(5);
        request.setOptions(Map.of("referenceImages", List.of("https://v.example/a.png")));
        new MuapiVideoProviderClient(api).submit(config("seedance-2-vip-omni-reference"), request);
        assertEquals("@image1 waves at @image2", bodies.get(0).getString("prompt"));
        assertEquals(List.of("https://v.example/a.png", "https://v.example/b.png"),
                bodies.get(0).getJSONArray("images_list"));
    }

    @Test
    void speechSubmitsAndReportsFailure() {
        MuapiAudioProviderClient client = new MuapiAudioProviderClient(api);
        MediaAudioGenerateRequest request = new MediaAudioGenerateRequest();
        request.setTtsText("hello");
        request.setVoiceCode("English_CalmWoman");
        request.setSpeechRate(50);
        client.submit(config("minimax-speech-2.6-hd"), request);
        assertEquals("English_CalmWoman", bodies.get(0).getString("voice_id"));
        assertEquals(1.5, bodies.get(0).getDoubleValue("speed"));
        resultBody = "{\"status\":\"failed\",\"error\":\"bad " + KEY + "\"}";
        ProviderTaskResult failed = client.query(config("minimax-speech-2.6-hd"), "req-1");
        assertEquals("FAILED", failed.getStatus());
        assertFalse(failed.getErrorMessage().contains(KEY));
        assertFalse(failed.getRawResponse().contains(KEY));
    }

    @Test
    void textReturnsTheReply() {
        resultBody = "{\"status\":\"completed\",\"outputs\":[\"Once upon a time\"]}";
        MediaTextGenerateRequest request = new MediaTextGenerateRequest();
        MediaTextGenerateRequest.TextMessageItem system = new MediaTextGenerateRequest.TextMessageItem();
        system.setRole("system");
        system.setContent("You write drama");
        MediaTextGenerateRequest.TextMessageItem user = new MediaTextGenerateRequest.TextMessageItem();
        user.setRole("user");
        user.setContent("Begin");
        request.setMessages(List.of(system, user));
        ProviderSubmitResult result = new MuapiTextProviderClient(api, 1, 1000)
                .submit(config("claude-sonnet-4-6"), request);
        assertEquals("Once upon a time", result.getDirectText());
        assertEquals("Begin", bodies.get(0).getString("prompt"));
        assertEquals("You write drama", bodies.get(0).getString("system_prompt"));
    }

    @Test
    void anUnfinishedTextRequestIsSentExactlyOnce() {
        resultBody = "{\"status\":\"processing\"}";
        MediaTextGenerateRequest request = new MediaTextGenerateRequest();
        request.setPrompt("hi");
        ProviderSubmitResult result = new MuapiTextProviderClient(api, 5, 30)
                .submit(config("claude-sonnet-4-6"), request);
        assertNull(result.getDirectText());
        assertNull(result.getConfirmedFailureCode());
        assertEquals(1, bodies.size());
    }

    @Test
    void ambiguousAnswersAreNotRetriedOrConfirmed() {
        MediaImageGenerateRequest request = new MediaImageGenerateRequest();
        request.setPrompt("a fox");
        for (int status : new int[] {500, 302, 200}) {
            submitStatus = status;
            submitBody = "{}";
            requests.clear();
            ProviderSubmitResult result = new MuapiImageProviderClient(api, null)
                    .submit(config("nano-banana-2"), request);
            assertNull(result.getProviderTaskId(), "status " + status);
            assertNull(result.getConfirmedFailureCode(), "status " + status);
            assertEquals(1, requests.size(), "status " + status);
        }
    }

    @Test
    void rejectionIsConfirmedAndNeverEchoesTheKey() {
        submitStatus = 401;
        submitBody = "{\"detail\":\"bad key " + KEY + "\"}";
        MediaImageGenerateRequest request = new MediaImageGenerateRequest();
        request.setPrompt("a fox");
        ProviderSubmitResult result = new MuapiImageProviderClient(api, null).submit(config("nano-banana-2"), request);
        assertEquals("PROVIDER_REQUEST_REJECTED", result.getConfirmedFailureCode());
        assertFalse(JSON.toJSONString(result).contains(KEY));
    }

    @Test
    void withoutAKeyNothingIsSent() {
        AiModelConfigVo config = config("nano-banana-2");
        config.setApiKey(null);
        MediaImageGenerateRequest request = new MediaImageGenerateRequest();
        request.setPrompt("a fox");
        assertThrows(RuntimeException.class, () -> new MuapiImageProviderClient(api, null).submit(config, request));
        assertThrows(RuntimeException.class, () -> Muapi.requireKey(config));
        assertTrue(requests.isEmpty());
    }

    @Test
    void toolCallsAreDescribedInThePromptAndReadBack() {
        resultBody = "{\"status\":\"completed\",\"outputs\":[\"Saving it.\\n```json\\n{\\\"tool_call\\\":{\\\"name\\\":\\\"save\\\",\\\"arguments\\\":{\\\"t\\\":\\\"a}b\\\"}}}\\n```\"]}";
        MediaTextGenerateRequest request = new MediaTextGenerateRequest();
        request.setPrompt("save it");
        request.setOptions(Map.of("tools", List.of(Map.of("type", "function",
                "function", Map.of("name", "save", "parameters", Map.of("type", "object")))),
                "tool_choice", "auto"));
        ProviderSubmitResult result = new MuapiTextProviderClient(api, 1, 1000)
                .submit(config("claude-sonnet-4-6"), request);
        assertEquals("Saving it.", result.getDirectText());
        assertEquals("save", result.getToolMessage().getToolCalls().get(0).getName());
        assertEquals("{\"t\":\"a}b\"}", result.getToolMessage().getToolCalls().get(0).getArguments());
        assertTrue(bodies.get(0).getString("system_prompt").contains("\"name\":\"save\""));
        assertEquals(java.util.Set.of("prompt", "system_prompt"), bodies.get(0).keySet());

        // The next turn carries the call and its result back as text.
        MediaTextGenerateRequest.TextMessageItem answer = new MediaTextGenerateRequest.TextMessageItem();
        answer.setRole("tool");
        answer.setToolCallId(result.getToolMessage().getToolCalls().get(0).getId());
        answer.setContent("saved");
        MediaTextGenerateRequest next = new MediaTextGenerateRequest();
        next.setMessages(List.of(result.getToolMessage(), answer));
        new MuapiTextProviderClient(api, 1, 1000).submit(config("claude-sonnet-4-6"), next);
        assertTrue(bodies.get(1).getString("prompt").contains("Function result (save): saved"));
    }

    @Test
    void theKeyOnlyGoesOverHttps() {
        assertEquals("https://api.muapi.ai/api/v1/x", api.endpoint("https://api.muapi.ai/api/v1/", "x").toString());
        assertThrows(RuntimeException.class, () -> api.endpoint("http://api.muapi.ai/api/v1", "x"));
        assertThrows(RuntimeException.class, () -> api.endpoint("https://user@api.muapi.ai", "x"));
        assertThrows(RuntimeException.class, () -> new MuapiApi(false).endpoint("http://127.0.0.1:1", "x"));
    }
}
