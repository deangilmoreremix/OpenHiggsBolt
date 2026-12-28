package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaVideoGenerateRequest;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.provider.VideoProviderClient;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiTasks;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** seedance-2-vip-image-to-video and kling-v2.1-master-i2v on the user's MuAPI account. */
@Component
@RequiredArgsConstructor
public class MuapiVideoProviderClient implements VideoProviderClient {
    private static final List<String> SEEDANCE_RATIOS = List.of("21:9", "16:9", "4:3", "1:1", "3:4", "9:16");
    private static final List<String> KLING_RATIOS = List.of("16:9", "9:16", "1:1");
    private final MuapiApi api;

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_VIDEO;
    }

    @Override
    public boolean supportsProviderCode(String providerCode) {
        return Muapi.isMuapi(providerCode);
    }

    @Override
    public void validateRequest(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        payload(config, request);
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> payload(config, request));
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }

    private static Map<String, Object> payload(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        boolean kling = String.valueOf(config.getRealModelCode()).startsWith("kling");
        if (request.getPrompt() == null || request.getPrompt().isBlank()) {
            throw new ServiceException("A video prompt is required");
        }
        if (request.getReferenceAudios() != null && !request.getReferenceAudios().isEmpty()
                || request.sourceVideoIds() != null && !request.sourceVideoIds().isEmpty()) {
            throw new ServiceException("This model does not accept reference audio or video");
        }
        Set<String> images = new LinkedHashSet<>();
        add(images, request.getImageUrl());
        String lastFrame = null;
        if (request.getOptions() != null) {
            add(images, request.getOptions().get("referenceImages"));
            for (String key : new String[] {"lastFrameImageUrl", "endImageUrl", "end_image_url"}) {
                Object value = request.getOptions().get(key);
                if (lastFrame == null && value instanceof String url && !url.isBlank()) lastFrame = url.trim();
            }
        }
        if (images.isEmpty()) throw new ServiceException("This model needs a first frame image");
        add(images, lastFrame);
        if (images.size() > (kling ? 1 : 2)) {
            throw new ServiceException(kling ? "This model accepts only a first frame"
                    : "This model accepts only a first and a last frame");
        }
        int duration = request.getDurationSeconds() != null ? request.getDurationSeconds()
                : config.getDefaultDurationSeconds() != null ? config.getDefaultDurationSeconds() : 5;
        if (kling ? duration != 5 && duration != 10 : duration < 4 || duration > 15) {
            throw new ServiceException(kling ? "This model makes 5 or 10 second clips"
                    : "This model makes 4 to 15 second clips");
        }
        String ratio = request.getAspectRatio();
        if ((ratio == null || ratio.isBlank()) && request.getOptions() != null) {
            Object value = request.getOptions().getOrDefault("aspect_ratio", request.getOptions().get("aspectRatio"));
            ratio = value == null ? null : value.toString();
        }
        if (ratio == null || ratio.isBlank()) ratio = config.getDefaultAspectRatio();
        if (ratio == null || ratio.isBlank()) ratio = "16:9";
        if (!(kling ? KLING_RATIOS : SEEDANCE_RATIOS).contains(ratio)) {
            throw new ServiceException("Unsupported aspect ratio");
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", request.getPrompt());
        payload.put("aspect_ratio", ratio);
        payload.put("duration", duration);
        if (kling) payload.put("image_url", images.iterator().next());
        else payload.put("images_list", new ArrayList<>(images));
        return payload;
    }

    private static void add(Set<String> target, Object value) {
        if (value instanceof String url && !url.isBlank()) target.add(url.trim());
        else if (value instanceof Iterable<?> items) items.forEach(item -> add(target, item));
    }
}
