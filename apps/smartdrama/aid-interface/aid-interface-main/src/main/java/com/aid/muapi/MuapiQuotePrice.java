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
import java.util.List;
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
        if (!MuapiCatalog.has(modelCode)) return null;
        try {
            AiModelConfigVo config = models.selectByModelCodeForUser(modelCode, userId);
            if (config == null) return null;
            MuapiCatalog.Input input = input(request);
            JsonNode price = api.estimate(config, config.getRealModelCode(), MuapiCatalog.payload(modelCode, input));
            return format(MuapiApi.cost(price), quantity);
        } catch (ServiceException | IllegalArgumentException incomplete) {
            return null;
        }
    }

    MuapiCatalog.Input input(JsonNode request) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        input.submitting = false;
        input.prompt = text(request, "prompt");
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
