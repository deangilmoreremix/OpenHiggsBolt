package com.aid.media.controller;

import com.aid.common.core.controller.BaseController;
import com.aid.common.core.domain.AjaxResult;
import com.aid.common.utils.SecurityUtils;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;
import com.aid.media.dto.MediaTaskResponse;
import com.aid.media.service.IMediaGenerationService;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiCatalog;
import com.aid.service.IAiModelConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Music on the signed-in user's own MuAPI account. Each generate call submits exactly once. */
@Tag(name = "MuAPI music", description = "Music with the user's own MuAPI key")
@RestController
@RequestMapping("/api/user/muapi/music")
@RequiredArgsConstructor
public class MuapiMusicController extends BaseController {

    private final IMediaGenerationService media;
    private final IAiModelConfigService models;
    private final MuapiApi api;

    @Data
    public static class MusicRequest {
        private String modelCode;
        private Map<String, Object> parameters;
    }

    @Data
    public static class TaskRequest {
        private Long taskId;
    }

    @PostMapping("/generate")
    public AjaxResult generate(@RequestBody MusicRequest input) {
        Map<String, Object> options = checked(input);
        MediaAudioGenerateRequest request = new MediaAudioGenerateRequest();
        request.setUserId(SecurityUtils.getUserId());
        request.setModelName(input.getModelCode());
        request.setTtsText(List.of("prompt", "style", "title", "lyrics").stream()
                .map(options::get).filter(value -> value instanceof String text && !text.isBlank())
                .map(Object::toString).findFirst().orElse(input.getModelCode()));
        request.setOptions(options);
        request.setBizTaskType("muapi_music");
        return view(media.generateAudio(request));
    }

    /** MuAPI's own price for these settings; creates nothing. */
    @PostMapping("/estimate")
    public AjaxResult estimate(@RequestBody MusicRequest input) {
        Map<String, Object> options = checked(input);
        AiModelConfigVo config = models.selectByModelCodeForUser(input.getModelCode(), SecurityUtils.getUserId());
        Muapi.requireKey(config);
        JsonNode price = config == null ? null : api.estimate(config, config.getRealModelCode(), payload(input.getModelCode(), options));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("cost", cost(price));
        return AjaxResult.success(data);
    }

    @PostMapping("/status")
    public AjaxResult status(@RequestBody TaskRequest input) {
        // Reads the stored task only; the task dispatcher does the provider polling.
        return view(media.queryTaskByOwner(input.getTaskId(), SecurityUtils.getUserId()));
    }

    /** The task id goes out as text: it is too large for a JavaScript number. */
    private static AjaxResult view(MediaTaskResponse task) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("taskId", String.valueOf(task.getTaskId()));
        data.put("status", task.getStatus());
        data.put("ossUrl", task.getOssUrl());
        data.put("originUrl", task.getOriginUrl());
        data.put("userMessage", task.getUserMessage());
        data.put("errorMessage", task.getErrorMessage());
        return AjaxResult.success(data);
    }

    private static Map<String, Object> checked(MusicRequest input) {
        if (input == null || !MuapiCatalog.has(input.getModelCode())
                || !"music".equals(MuapiCatalog.model(input.getModelCode()).mode())) {
            throw new com.aid.common.exception.ServiceException("音乐请求无效");
        }
        Map<String, Object> options = input.getParameters() == null
                ? new LinkedHashMap<>() : new LinkedHashMap<>(input.getParameters());
        payload(input.getModelCode(), options);
        return options;
    }

    private static Map<String, Object> payload(String modelCode, Map<String, Object> options) {
        MuapiCatalog.Input request = new MuapiCatalog.Input();
        request.options = options;
        return MuapiCatalog.payload(modelCode, request);
    }

    /** Same field names the studios read from MuAPI's estimate. */
    private static String cost(JsonNode price) {
        if (price == null) return null;
        if (price.isValueNode()) return price.asText();
        for (String name : List.of("cost", "estimated_cost", "estimate", "price", "amount", "total", "usd")) {
            if (price.hasNonNull(name) && price.get(name).isValueNode()) return price.get(name).asText();
        }
        return price.has("data") ? cost(price.get("data")) : null;
    }
}
