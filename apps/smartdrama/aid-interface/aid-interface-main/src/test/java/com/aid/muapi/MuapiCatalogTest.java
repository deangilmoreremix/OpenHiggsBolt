package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Every listed model must build a request that satisfies the schema generated from models.js. */
class MuapiCatalogTest {
    private static final String URL = "https://cdn.example/a";

    /** Exactly what a SmartDrama screen supplies for the model's mode. */
    private static MuapiCatalog.Input sample(MuapiCatalog.Model model) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        input.prompt = "a lighthouse at dusk";
        switch (model.mode()) {
            case "image_to_image", "image_to_video", "reference_to_video" -> input.images = List.of(URL);
            case "video_enhance" -> input.videos = List.of(URL);
            case "lip_sync" -> {
                input.videos = List.of(URL);
                input.audios = List.of(URL);
            }
            case "music" -> input.options = Map.of("prompt", "warm piano", "style", "jazz", "title", "Dusk",
                    "lyrics", "la la");
            default -> { }
        }
        // Models with a required multi-picture field say how many they need.
        for (MuapiCatalog.Param param : model.params().values()) {
            if (!input.images.isEmpty() && param.minItems() != null && param.minItems() > input.images.size()) {
                input.images = java.util.Collections.nCopies(param.minItems(), URL);
            }
        }
        return input;
    }

    @Test
    void everyListedModelBuildsARequestMatchingItsSchema() {
        assertTrue(MuapiCatalog.models().size() > 400);
        List<String> failures = new ArrayList<>();
        MuapiCatalog.models().forEach((code, model) -> {
            try {
                Map<String, Object> payload = MuapiCatalog.payload(code, sample(model));
                assertTrue(model.params().keySet().containsAll(payload.keySet()), "undeclared parameter " + payload.keySet());
                assertTrue(payload.keySet().containsAll(model.required()), "missing " + model.required());
                assertFalse(payload.isEmpty(), "empty request");
                payload.forEach((name, value) -> {
                    MuapiCatalog.Param param = model.params().get(name);
                    if (value instanceof List<?> list) {
                        assertEquals("array", param.type(), name);
                        if (param.maxItems() != null) assertTrue(list.size() <= param.maxItems(), name);
                    } else {
                        assertNotEquals("array", param.type(), name);
                        if (param.allowed() != null) assertTrue(param.allowed().contains(value), name + "=" + value);
                        if ("string".equals(param.type())) assertInstanceOf(String.class, value, name);
                        if ("boolean".equals(param.type())) assertInstanceOf(Boolean.class, value, name);
                    }
                });
            } catch (RuntimeException | AssertionError failure) {
                failures.add(code + ": " + failure.getMessage());
            }
        });
        assertEquals(List.of(), failures);
    }

    @Test
    void refusesValuesAndInputsTheModelDoesNotDeclare() {
        String code = MuapiCatalog.models().entrySet().stream()
                .filter(entry -> "text_to_image".equals(entry.getValue().mode())
                        && entry.getValue().params().containsKey("aspect_ratio")
                        && entry.getValue().params().get("aspect_ratio").allowed() != null)
                .map(Map.Entry::getKey).findFirst().orElseThrow();
        MuapiCatalog.Input input = sample(MuapiCatalog.model(code));
        input.options = Map.of("made_up", "value");
        assertFalse(MuapiCatalog.payload(code, input).containsKey("made_up"));
        input.aspectRatio = "7:5";
        assertThrows(ServiceException.class, () -> MuapiCatalog.payload(code, input));
        input.aspectRatio = null;
        input.images = List.of(URL);
        assertThrows(ServiceException.class, () -> MuapiCatalog.payload(code, input));
        assertThrows(ServiceException.class, () -> MuapiCatalog.payload("muapi-nope", input));
    }
}
