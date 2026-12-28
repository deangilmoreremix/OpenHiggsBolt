package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;
import com.aid.media.provider.AudioProviderClient;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiCatalog;
import com.aid.muapi.MuapiTasks;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** minimax-speech-2.6-turbo and -hd on the user's MuAPI account. */
@Component
@RequiredArgsConstructor
public class MuapiAudioProviderClient implements AudioProviderClient {
    private static final int MAX_CHARS = 10_000;
    private static final List<String> EMOTIONS =
            List.of("happy", "sad", "angry", "fearful", "disgusted", "surprised", "neutral");
    private static final List<String> FORMATS = List.of("mp3", "wav", "pcm", "flac");
    private final MuapiApi api;

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_SPEECH;
    }

    @Override
    public boolean supportsProviderCode(String providerCode) {
        return Muapi.isMuapi(providerCode);
    }

    @Override
    public boolean supportsModel(String modelName) {
        return false;
    }

    @Override
    public void validate(AiModelConfigVo config, MediaAudioGenerateRequest request, boolean verifyMetadata) {
        if (MuapiCatalog.has(config.getModelCode())) {
            music(config, request);
            return;
        }
        if (request.getTtsText() == null || request.getTtsText().isBlank()) {
            throw new ServiceException("请输入配音文本");
        }
        if (request.getTtsText().length() > MAX_CHARS) throw new ServiceException("配音文本过长");
        if (request.getVoiceCode() == null || request.getVoiceCode().isBlank()) {
            throw new ServiceException("请选择音色");
        }
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaAudioGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> payload(config, request));
    }

    private Map<String, Object> payload(AiModelConfigVo config, MediaAudioGenerateRequest request) {
        validate(config, request, false);
        if (MuapiCatalog.has(config.getModelCode())) return music(config, request);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", request.getTtsText());
        payload.put("voice_id", request.getVoiceCode());
        // Framework speed is a percentage offset (-50..100); MuAPI takes a 0.5..2.0 multiplier.
        if (request.getSpeechRate() != null) {
            payload.put("speed", Math.max(0.5, Math.min(2.0, 1 + request.getSpeechRate() / 100.0)));
        }
        if (request.getPitch() != null) payload.put("pitch", request.getPitch());
        if (request.getEmotion() != null && EMOTIONS.contains(request.getEmotion())) {
            payload.put("emotion", request.getEmotion());
        }
        String format = request.getAudioFormat() == null ? "mp3" : request.getAudioFormat().toLowerCase();
        payload.put("format", FORMATS.contains(format) ? format : "mp3");
        payload.put("sample_rate", 32000);
        return payload;
    }

    private static Map<String, Object> music(AiModelConfigVo config, MediaAudioGenerateRequest request) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        if (request.getOptions() != null) input.options = request.getOptions();
        return MuapiCatalog.payload(config.getModelCode(), input);
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }
}
