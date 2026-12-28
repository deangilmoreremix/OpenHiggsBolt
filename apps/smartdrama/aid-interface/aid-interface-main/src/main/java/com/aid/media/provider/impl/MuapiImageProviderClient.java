package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaImageGenerateRequest;
import com.aid.media.provider.ImageProviderClient;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiCatalog;
import com.aid.muapi.MuapiTasks;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** nano-banana-2, nano-banana-2-edit, bytedance-seedream-v4.5 and seedvr2-image-upscale on the user's MuAPI account. */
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
        if (MuapiCatalog.has(config.getModelCode())) {
            if (request.getMaskImageUrl() != null && !request.getMaskImageUrl().isBlank()) {
                throw new ServiceException("该模型不支持蒙版编辑");
            }
            catalogPayload(config, request);
        } else if (upscaling(config)) {
            if (references.size() != 1) throw new ServiceException("图片高清需要一张原图");
        } else if (editing(config)) {
            if (references.isEmpty()) throw new ServiceException("该模型至少需要一张参考图");
            if (references.size() > MAX_REFERENCES) throw new ServiceException("参考图数量过多");
        } else if (!references.isEmpty()) {
            throw new ServiceException("该模型不支持参考图");
        }
        if (request.getMaskImageUrl() != null && !request.getMaskImageUrl().isBlank()) {
            throw new ServiceException("该模型不支持蒙版编辑");
        }
        if (request.getExpectedImageCount() != null && request.getExpectedImageCount() > 1) {
            throw new ServiceException("该模型每次只能生成一张图片");
        }
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaImageGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> payload(config, request));
    }

    private Map<String, Object> payload(AiModelConfigVo config, MediaImageGenerateRequest request) {
        validateRequest(config, request);
        if (MuapiCatalog.has(config.getModelCode())) return catalogPayload(config, request);
        Map<String, Object> payload = new LinkedHashMap<>();
        if (upscaling(config)) {
            // The upscaler takes only the source picture and a target resolution.
            payload.put("image_url", references(request).get(0));
            Object wanted = option(request, "resolution");
            payload.put("resolution", wanted != null && wanted.toString().trim().matches("(?i)[248]k")
                    ? wanted.toString().trim().toLowerCase() : resolution(config, request));
            return payload;
        }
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

    private static Map<String, Object> catalogPayload(AiModelConfigVo config, MediaImageGenerateRequest request) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        input.prompt = request.getPrompt();
        input.images = references(request);
        Object ratio = option(request, "aspect_ratio", "aspectRatio");
        input.aspectRatio = ratio == null ? null : ratio.toString().trim();
        input.size = request.getSize() != null ? request.getSize().trim() : config.getDefaultSizeCode();
        if (request.getOptions() != null) input.options = request.getOptions();
        return MuapiCatalog.payload(config.getModelCode(), input);
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }

    private static boolean upscaling(AiModelConfigVo config) {
        return "seedvr2-image-upscale".equals(config.getRealModelCode());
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
        if (!RATIOS.contains(ratio)) throw new ServiceException("不支持的画面比例");
        return ratio;
    }

    private static String resolution(AiModelConfigVo config, MediaImageGenerateRequest request) {
        for (String candidate : new String[] {request.getSize(), config.getDefaultSizeCode()}) {
            if (candidate != null && candidate.trim().matches("(?i)[124]k")) return candidate.trim().toLowerCase();
        }
        return "2k";
    }
}
