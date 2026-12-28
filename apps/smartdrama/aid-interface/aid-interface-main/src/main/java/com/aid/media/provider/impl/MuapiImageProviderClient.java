package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaImageGenerateRequest;
import com.aid.media.provider.ImageProviderClient;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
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

/** nano-banana-2, nano-banana-2-edit and bytedance-seedream-v4.5 on the user's MuAPI account. */
@Component
@RequiredArgsConstructor
public class MuapiImageProviderClient implements ImageProviderClient {
    private static final int MAX_REFERENCES = 14;
    private static final List<String> RATIOS = List.of("1:1", "16:9", "9:16", "4:3", "3:4", "2:3", "3:2", "21:9");
    private final MuapiApi api;

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_IMAGE;
    }

    @Override
    public boolean supportsProviderCode(String providerCode) {
        return Muapi.isMuapi(providerCode);
    }

    @Override
    public void validateRequest(AiModelConfigVo config, MediaImageGenerateRequest request) {
        List<String> references = references(request);
        if (editing(config)) {
            if (references.isEmpty()) throw new ServiceException("This model needs at least one reference image");
            if (references.size() > MAX_REFERENCES) throw new ServiceException("Too many reference images");
        } else if (!references.isEmpty()) {
            throw new ServiceException("This model does not accept reference images");
        }
        if (request.getMaskImageUrl() != null && !request.getMaskImageUrl().isBlank()) {
            throw new ServiceException("This model does not support masked editing");
        }
        if (request.getExpectedImageCount() != null && request.getExpectedImageCount() > 1) {
            throw new ServiceException("This model makes one image per request");
        }
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaImageGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> payload(config, request));
    }

    private Map<String, Object> payload(AiModelConfigVo config, MediaImageGenerateRequest request) {
        validateRequest(config, request);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", request.getPrompt());
        payload.put("aspect_ratio", aspectRatio(config, request));
        if (String.valueOf(config.getRealModelCode()).startsWith("bytedance-seedream")) {
            payload.put("quality", "4k".equals(resolution(config, request)) ? "high" : "basic");
        } else {
            payload.put("resolution", resolution(config, request));
        }
        if (editing(config)) payload.put("images_list", references(request));
        return payload;
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }

    private static boolean editing(AiModelConfigVo config) {
        return String.valueOf(config.getRealModelCode()).endsWith("-edit");
    }

    private static List<String> references(MediaImageGenerateRequest request) {
        Set<String> urls = new LinkedHashSet<>();
        add(urls, request.getReferenceImageUrl());
        if (request.getOptions() != null) {
            add(urls, request.getOptions().get("referenceImages"));
            add(urls, request.getOptions().get("images"));
        }
        return new ArrayList<>(urls);
    }

    private static void add(Set<String> target, Object value) {
        if (value instanceof String url && !url.isBlank()) target.add(url.trim());
        else if (value instanceof Iterable<?> items) items.forEach(item -> add(target, item));
    }

    private static Object option(MediaImageGenerateRequest request, String... keys) {
        if (request.getOptions() == null) return null;
        for (String key : keys) {
            Object value = request.getOptions().get(key);
            if (value != null && !value.toString().isBlank()) return value;
        }
        return null;
    }

    static String aspectRatio(AiModelConfigVo config, MediaImageGenerateRequest request) {
        Object wanted = option(request, "aspect_ratio", "aspectRatio");
        if (wanted == null && request.getSize() != null && request.getSize().matches("\\d+:\\d+")) {
            wanted = request.getSize();
        }
        if (wanted == null && request.getSize() != null && request.getSize().matches("\\d{2,5}[x*X]\\d{2,5}")) {
            String[] parts = request.getSize().split("[x*X]");
            double actual = Double.parseDouble(parts[0]) / Double.parseDouble(parts[1]);
            wanted = RATIOS.stream().min(java.util.Comparator.comparingDouble(ratio -> {
                String[] pair = ratio.split(":");
                return Math.abs(Math.log(actual * Integer.parseInt(pair[1]) / Integer.parseInt(pair[0])));
            })).orElse(null);
        }
        if (wanted == null) wanted = config.getDefaultAspectRatio();
        String ratio = wanted == null || wanted.toString().isBlank() ? "1:1" : wanted.toString().trim();
        if (!RATIOS.contains(ratio)) throw new ServiceException("Unsupported aspect ratio");
        return ratio;
    }

    private static String resolution(AiModelConfigVo config, MediaImageGenerateRequest request) {
        for (String candidate : new String[] {request.getSize(), config.getDefaultSizeCode()}) {
            if (candidate != null && candidate.trim().matches("(?i)[124]k")) return candidate.trim().toLowerCase();
        }
        return "2k";
    }
}
