package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.service.IAiModelConfigService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** MuAPI's own price for a generation the user is about to start. A price lookup creates and charges nothing. */
@Component
@RequiredArgsConstructor
public class MuapiQuotePrice {
    private final MuapiApi api;
    private final IAiModelConfigService models;
    private final ObjectMapper json;

    /** Text to show, or null when MuAPI cannot price these settings. */
    public String text(String modelCode, Long userId, JsonNode request, int quantity) {
        try {
            AiModelConfigVo config = models.selectByModelCodeForUser(modelCode, userId);
            if (config == null) return null;
            MuapiCatalog.Input input = input(request);
            Map<String, Object> payload = MuapiCatalog.has(modelCode)
                    ? MuapiCatalog.payload(modelCode, input) : builtIn(config, input);
            if (payload == null) return null;
            JsonNode price = api.estimate(config, config.getRealModelCode(), payload);
            return format(MuapiApi.cost(price), quantity);
        } catch (ServiceException | IllegalArgumentException incomplete) {
            return null;
        }
    }

    /**
     * The first-release models are not in the catalogue; these are the price-relevant settings their provider
     * clients send. Text is billed by length and upscalers need the source file, so neither is priced.
     */
    private static Map<String, Object> builtIn(AiModelConfigVo config, MuapiCatalog.Input input) {
        String type = config.getModelType();
        String model = String.valueOf(config.getRealModelCode());
        if (!("image".equals(type) || "video".equals(type)) || model.contains("upscale") || model.contains("lipsync")) {
            return null;
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", input.prompt);
        String ratio = input.aspectRatio != null ? input.aspectRatio : config.getDefaultAspectRatio();
        if (ratio != null) payload.put("aspect_ratio", ratio);
        if ("video".equals(type)) {
            Integer duration = input.duration != null ? input.duration : config.getDefaultDurationSeconds();
            if (duration != null) payload.put("duration", duration);
        } else {
            String size = input.size != null ? input.size : config.getDefaultSizeCode();
            if (size != null) payload.put("resolution", size.toLowerCase(Locale.ROOT));
        }
        return payload;
    }

    MuapiCatalog.Input input(JsonNode request) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        input.submitting = false;
        String prompt = text(request, "prompt");
        // The price does not depend on the wording, and a quote is asked for before the user has typed any.
        input.prompt = prompt != null ? prompt : "price check";
        input.size = text(request, "size");
        input.aspectRatio = text(request, "aspectRatio");
        JsonNode options = request.path("options");
        if (options.isObject()) input.options = json.convertValue(options, Map.class);
        if (input.aspectRatio == null && input.options.get("aspectRatio") instanceof String ratio) input.aspectRatio = ratio;
        JsonNode duration = request.has("duration") ? request.get("duration") : options.path("duration");
        if (duration != null && duration.canConvertToInt() && duration.asInt() > 0) input.duration = duration.asInt();
        List<String> images = new ArrayList<>();
        add(images, request.path("imageUrl"));
        options.path("referenceImages").forEach(node -> add(images, node));
        input.images = images;
        return input;
    }

    static String format(String cost, int quantity) {
        if (cost == null) return null;
        try {
            BigDecimal total = new BigDecimal(cost.trim()).multiply(BigDecimal.valueOf(Math.max(1, quantity)));
            if (total.signum() <= 0) return null;
            return "About $" + total.setScale(4, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
                    + " on MuAPI";
        } catch (NumberFormatException notANumber) {
            return null;
        }
    }

    private static void add(List<String> images, JsonNode node) {
        if (node.isTextual() && !node.asText().isBlank()) images.add(node.asText());
    }

    private static String text(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isTextual() && !value.asText().isBlank() ? value.asText() : null;
    }
}
