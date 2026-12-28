package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;
import com.aid.media.provider.AudioOutputItem;
import com.aid.media.provider.AudioProviderClient;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.service.ModelResourceUrlSigner;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiTasks;
import com.alibaba.fastjson2.JSON;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** Video dubbing with MuAPI's heygen-video-translate on the user's account. */
@Component
@RequiredArgsConstructor
public class MuapiDubbingProviderClient implements AudioProviderClient {
    private final MuapiApi api;
    private final ModelResourceUrlSigner signer;

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_DUBBING;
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
    public boolean usesStructuredInput() {
        return true;
    }

    @Override
    public void validate(AiModelConfigVo config, MediaAudioGenerateRequest request, boolean verifyMetadata) {
        Map<String, Object> options = request.getOptions();
        if (options == null || !(options.get("video_url") instanceof String video) || video.isBlank()) {
            throw new ServiceException("请选择要配音的视频");
        }
        List<String> languages = JSON.parseObject(config.getCapabilityJson()).getList("languages", String.class);
        if (languages == null || !(options.get("language") instanceof String language) || !languages.contains(language)) {
            throw new ServiceException("请选择目标语言");
        }
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaAudioGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> {
            validate(config, request, false);
            return Map.of("video_url", signer.signImageUrl((String) request.getOptions().get("video_url")),
                    "language", request.getOptions().get("language"));
        });
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        ProviderTaskResult result = MuapiTasks.query(api, config, providerTaskId);
        if ("SUCCEEDED".equals(result.getStatus())) {
            AudioOutputItem video = new AudioOutputItem();
            video.setMediaType("VIDEO");
            video.setUrl(result.getResultUrl());
            result.setAudioOutputs(List.of(video));
        }
        return result;
    }
}
