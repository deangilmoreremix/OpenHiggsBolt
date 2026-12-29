package com.aid.muapi;

import com.aid.aid.domain.AidAiVoiceLibrary;
import com.aid.aid.service.IAidAiVoiceLibraryService;
import com.aid.common.oss.factory.OssFactory;
import com.aid.common.aid.oss.util.MediaUrlResolver;
import com.aid.common.core.redis.RedisCache;
import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.service.IAiModelConfigService;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * One short preview per MuAPI voice, made the first time someone asks for it with their own key and then
 * reused by everyone (stored on the voice row), so it is never paid for twice. An accepted job is remembered
 * until its audio is stored: asking again polls it instead of submitting a new one.
 */
@Slf4j
@Service
public class MuapiVoiceSampleService {
    static final String SAMPLE_TEXT = "Hi there. This is how I sound when I tell your story.";
    private static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final int POLLS = 20;

    private final IAidAiVoiceLibraryService voices;
    private final IAiModelConfigService models;
    private final MuapiApi api;
    private final RedisCache redis;
    private final MediaUrlResolver urls;
    private final boolean allowLoopbackHttp;

    public MuapiVoiceSampleService(IAidAiVoiceLibraryService voices, IAiModelConfigService models, MuapiApi api,
            RedisCache redis, MediaUrlResolver urls,
            @Value("${aid.muapi.allow-loopback-http:${MUAPI_ALLOW_LOOPBACK_HTTP:false}}") boolean allowLoopbackHttp) {
        this.voices = voices;
        this.models = models;
        this.api = api;
        this.redis = redis;
        this.urls = urls;
        this.allowLoopbackHttp = allowLoopbackHttp;
    }

    /** Full playable address of the voice's preview. */
    public String sample(Long voiceLibraryId, long userId) {
        AidAiVoiceLibrary voice = voiceLibraryId == null ? null : voices.getById(voiceLibraryId);
        if (voice == null || !"0".equals(voice.getStatus()) || !"0".equals(voice.getDelFlag())) {
            throw new ServiceException("音色不可用");
        }
        if (voice.getSampleUrl() != null && !voice.getSampleUrl().isBlank()) return urls.toFullUrl(voice.getSampleUrl());
        AiModelConfigVo config = models.selectByModelId(voice.getModelId());
        if (config == null || !Muapi.isMuapi(config.getProviderCode())) throw new ServiceException("该音色暂无试听");
        Muapi.requireKey(config);

        String lock = "muapi:sample:lock:" + voice.getId();
        if (!Boolean.TRUE.equals(redis.redisTemplate.opsForValue().setIfAbsent(lock, userId, 180, TimeUnit.SECONDS))) {
            throw new ServiceException("试听正在生成，请稍后再试");
        }
        try {
            AidAiVoiceLibrary latest = voices.getById(voice.getId());
            if (latest.getSampleUrl() != null && !latest.getSampleUrl().isBlank()) {
                return urls.toFullUrl(latest.getSampleUrl());
            }
            return generate(voice, config, userId);
        } finally {
            redis.deleteObject(lock);
        }
    }

    private String generate(AidAiVoiceLibrary voice, AiModelConfigVo config, long userId) {
        // Keyed by user: only the account that paid for a job can read it back.
        String pending = "muapi:sample:pending:" + userId + ":" + voice.getId();
        String requestId = redis.getCacheObject(pending);
        if (requestId == null) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("prompt", SAMPLE_TEXT);
            payload.put("voice_id", voice.getVoiceCode());
            payload.put("format", "mp3");
            payload.put("sample_rate", 32000);
            MuapiApi.Submission sent = api.submit(config, config.getRealModelCode(), payload);
            if (sent.outcome() != MuapiApi.Outcome.ACCEPTED) {
                throw new ServiceException(sent.message());
            }
            requestId = sent.requestId();
            redis.setCacheObject(pending, requestId, 24, TimeUnit.HOURS);
        }
        for (int i = 0; i < POLLS; i++) {
            MuapiApi.Prediction poll = api.poll(config, requestId);
            String output = poll.outputs().stream().filter(MuapiTasks::isUrl).findFirst().orElse(null);
            if (poll.succeeded() && output != null) {
                String stored = store(output);
                voices.update(Wrappers.<AidAiVoiceLibrary>lambdaUpdate().eq(AidAiVoiceLibrary::getId, voice.getId())
                        .set(AidAiVoiceLibrary::getSampleUrl, stored).set(AidAiVoiceLibrary::getSampleText, SAMPLE_TEXT));
                redis.deleteObject(pending);
                return urls.toFullUrl(stored);
            }
            if (poll.succeeded() || poll.failed()) {
                redis.deleteObject(pending);
                throw new ServiceException("MuAPI 生成失败");
            }
            try {
                Thread.sleep(1000);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        throw new ServiceException("试听正在生成，请稍后再试");
    }

    /** Copies the provider's file into the app's own storage. No key is sent here. */
    private String store(String output) {
        try {
            URI uri = URI.create(output);
            boolean loopback = allowLoopbackHttp && "http".equalsIgnoreCase(uri.getScheme())
                    && ("127.0.0.1".equals(uri.getHost()) || "localhost".equals(uri.getHost()));
            if (!"https".equalsIgnoreCase(uri.getScheme()) && !loopback) throw new ServiceException("试听失败");
            HttpClient.Builder client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER)
                    .connectTimeout(Duration.ofSeconds(15));
            if (ProxySelector.getDefault() != null) client.proxy(ProxySelector.getDefault());
            HttpResponse<InputStream> response = client.build().send(
                    HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(30)).GET().build(),
                    HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream body = response.body()) {
                byte[] bytes = body.readNBytes(MAX_BYTES + 1);
                if (response.statusCode() != 200 || bytes.length == 0 || bytes.length > MAX_BYTES) {
                    throw new ServiceException("试听失败");
                }
                return OssFactory.instance().uploadSuffix(bytes, ".mp3", "audio/mpeg").getUrl();
            }
        } catch (IOException | IllegalArgumentException failed) {
            log.warn("voice preview could not be stored: {}", failed.getClass().getSimpleName());
            throw new ServiceException("试听失败");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new ServiceException("试听失败");
        }
    }
}
