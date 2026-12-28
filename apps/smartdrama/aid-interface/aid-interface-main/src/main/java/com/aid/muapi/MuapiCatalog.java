package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

/**
 * Builds a MuAPI request for any generated catalogue model from the parameters that model declares.
 * {@code muapi/catalog.json} comes from tools/generate-muapi-catalog.mjs; nothing outside it is ever sent.
 */
public final class MuapiCatalog {
    public record Param(String type, List<Object> allowed, Object defaultValue, Double minValue, Double maxValue,
                        Integer maxItems, Integer minItems) { }

    public record Model(String endpoint, String type, String mode, String imageField, List<String> required,
                        Map<String, Param> params) { }

    /** What a SmartDrama request can supply, under neutral names. */
    public static final class Input {
        public String prompt;
        public String aspectRatio;
        public String size;
        public Integer duration;
        public List<String> images = List.of();
        public String lastFrame;
        public List<String> videos = List.of();
        public List<String> audios = List.of();
        public Map<String, Object> options = Map.of();
        /** False while quoting, before reference media have been resolved to addresses. */
        public boolean submitting = true;
    }

    private static final List<String> LAST_FRAME = List.of("last_image", "end_image_url", "last_image_url", "last_frame_url");
    private static final Map<String, Model> MODELS = load();

    private MuapiCatalog() { }

    public static boolean has(String modelCode) {
        return modelCode != null && MODELS.containsKey(modelCode);
    }

    public static Model model(String modelCode) {
        return MODELS.get(modelCode);
    }

    public static Map<String, Model> models() {
        return MODELS;
    }

    public static Map<String, Object> payload(String modelCode, Input input) {
        Model model = MODELS.get(modelCode);
        if (model == null) throw new ServiceException("MuAPI 模型未登记");
        String imageField = model.imageField() != null ? model.imageField()
                : List.of("images_list", "image_url", "first_frame_url").stream()
                        .filter(model.params()::containsKey).findFirst().orElse(null);
        Map<String, Object> payload = new LinkedHashMap<>();
        List<String> images = new ArrayList<>(input.images);
        String lastFrame = input.lastFrame;
        String lastField = LAST_FRAME.stream().filter(model.params()::containsKey).findFirst().orElse(null);
        if (lastFrame != null && lastField == null) throw new ServiceException("该模型不支持尾帧图片");
        boolean takesImages = imageField != null && !"text_to_image".equals(model.mode())
                && !"text_to_video".equals(model.mode());
        if (!images.isEmpty() && !takesImages) throw new ServiceException("该模型不支持参考图");
        for (Map.Entry<String, Param> entry : model.params().entrySet()) {
            String name = entry.getKey();
            Param param = entry.getValue();
            Object value;
            if (name.equals(imageField) && takesImages) {
                if (images.isEmpty()) {
                    if ("image_to_image".equals(model.mode()) || "image_to_video".equals(model.mode())) {
                        throw new ServiceException("该模型至少需要一张参考图");
                    }
                    continue;
                }
                int limit = "array".equals(param.type()) ? param.maxItems() == null ? 10 : param.maxItems() : 1;
                if (images.size() > limit) throw new ServiceException("参考图数量过多");
                if (param.minItems() != null && images.size() < param.minItems()) {
                    throw new ServiceException("该模型至少需要 " + param.minItems() + " 张参考图");
                }
                value = "array".equals(param.type()) ? images : images.get(0);
            } else if (name.equals(lastField)) {
                value = lastFrame;
            } else {
                value = switch (name) {
                    case "prompt" -> blank(input.prompt) ? input.options.get(name) : input.prompt;
                    case "aspect_ratio" -> chosen(param, input.aspectRatio != null ? input.aspectRatio : ratioOf(input.size, param), "画面比例");
                    case "resolution", "quality" -> preferred(param, input.options.get(name), input.options.get("resolution"), input.size);
                    case "width", "height" -> dimension(input.size, "width".equals(name));
                    case "duration" -> duration(param, input.duration);
                    case "video_url" -> first(input.videos);
                    case "videos_list", "video_files", "video_urls", "reference_video_urls" -> several(input.videos);
                    case "audio_url" -> first(input.audios);
                    case "audio_files", "audios_list" -> several(input.audios);
                    case "generate_audio", "enable_audio", "generate_audio_switch", "sound", "audio" ->
                            "boolean".equals(param.type()) ? input.options.get("audio") : input.options.get(name);
                    case "num_images" -> 1;
                    default -> input.options.get(name);
                };
            }
            if (value == null || value instanceof String text && text.isBlank()) {
                // Required settings and fixed choices get the declared default; anything else is left to MuAPI.
                if (param.defaultValue() == null || !(model.required().contains(name)
                        || name.equals("aspect_ratio") || name.equals("duration") || name.equals("resolution")
                        || name.equals("quality"))) continue;
                value = param.defaultValue();
            }
            payload.put(name, checked(name, param, value));
        }
        if (!input.videos.isEmpty() && payload.keySet().stream().noneMatch(name -> name.startsWith("video") || name.endsWith("video_urls"))) {
            throw new ServiceException("该模型不支持参考视频");
        }
        if (!input.audios.isEmpty() && payload.keySet().stream().noneMatch(name -> name.startsWith("audio"))) {
            throw new ServiceException("该模型不支持参考音频");
        }
        for (String name : model.required()) {
            if (payload.containsKey(name)) continue;
            // Addresses of reference media may not exist yet when only a price is being asked for.
            if (!input.submitting && (name.startsWith("video") || name.startsWith("audio"))) continue;
            throw new ServiceException("缺少必填参数：" + name);
        }
        return payload;
    }

    private static Object checked(String name, Param param, Object value) {
        if (param.allowed() != null && !(value instanceof List<?>)) {
            return param.allowed().stream()
                    .filter(option -> String.valueOf(option).equalsIgnoreCase(String.valueOf(value))).findFirst()
                    .orElseThrow(() -> new ServiceException("参数不在模型允许范围：" + name));
        }
        String type = param.type();
        if ("boolean".equals(type)) {
            if (!(value instanceof Boolean)) throw new ServiceException("参数类型错误：" + name);
        } else if ("int".equals(type) || "integer".equals(type) || "number".equals(type) || "float".equals(type)) {
            // MuAPI schemas label fractions such as 0.65 "int", so only the range is enforced.
            if (!(value instanceof Number number)
                    || param.minValue() != null && number.doubleValue() < param.minValue()
                    || param.maxValue() != null && number.doubleValue() > param.maxValue()) {
                throw new ServiceException("参数超出范围：" + name);
            }
        } else if ("string".equals(type) && !(value instanceof String)) {
            throw new ServiceException("参数类型错误：" + name);
        }
        return value;
    }

    private static Object chosen(Param param, String wanted, String label) {
        if (blank(wanted)) return null;
        if (param.allowed() == null) return wanted;
        if (param.allowed().stream().noneMatch(option -> wanted.equalsIgnoreCase(String.valueOf(option)))) {
            throw new ServiceException("不支持的" + label);
        }
        return wanted;
    }

    /** The first candidate the model offers; SmartDrama sizes such as 1024*1024 are simply not offered. */
    private static Object preferred(Param param, Object... candidates) {
        for (Object candidate : candidates) {
            if (candidate == null) continue;
            if (param.allowed() == null) continue;
            for (Object option : param.allowed()) {
                if (String.valueOf(option).equalsIgnoreCase(candidate.toString())) return option;
            }
        }
        return null;
    }

    private static Object duration(Param param, Integer seconds) {
        if (seconds == null) return null;
        if (param.minValue() != null && seconds < param.minValue() || param.maxValue() != null && seconds > param.maxValue()
                || param.allowed() != null && param.allowed().stream()
                        .noneMatch(option -> String.valueOf(option).equals(String.valueOf(seconds)))) {
            throw new ServiceException("该模型不支持此时长");
        }
        return seconds;
    }

    private static String ratioOf(String size, Param param) {
        if (size == null || param.allowed() == null) return null;
        if (size.matches("\\d+:\\d+")) return size;
        if (!size.matches("\\d{2,5}[x*X]\\d{2,5}")) return null;
        String[] parts = size.split("[x*X]");
        double actual = Double.parseDouble(parts[0]) / Double.parseDouble(parts[1]);
        return param.allowed().stream().map(String::valueOf).filter(ratio -> ratio.matches("\\d+:\\d+"))
                .min(java.util.Comparator.comparingDouble(ratio -> {
                    String[] pair = ratio.split(":");
                    return Math.abs(Math.log(actual * Integer.parseInt(pair[1]) / Integer.parseInt(pair[0])));
                })).orElse(null);
    }

    private static Integer dimension(String size, boolean width) {
        if (size == null || !size.matches("\\d{2,5}[x*X]\\d{2,5}")) return null;
        return Integer.valueOf(size.split("[x*X]")[width ? 0 : 1]);
    }

    private static String first(List<String> values) {
        if (values.size() > 1) throw new ServiceException("参考素材数量过多");
        return values.isEmpty() ? null : values.get(0);
    }

    private static List<String> several(List<String> values) {
        return values.isEmpty() ? null : values;
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static Map<String, Model> load() {
        try (InputStream in = MuapiCatalog.class.getResourceAsStream("/muapi/catalog.json")) {
            ObjectMapper json = new ObjectMapper()
                    .configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                    .addMixIn(Param.class, ParamNames.class);
            return json.readValue(in, new TypeReference<LinkedHashMap<String, Model>>() { });
        } catch (IOException broken) {
            throw new UncheckedIOException(broken);
        }
    }

    private abstract static class ParamNames {
        @com.fasterxml.jackson.annotation.JsonProperty("enum") List<Object> allowed;
        @com.fasterxml.jackson.annotation.JsonProperty("default") Object defaultValue;
    }
}
