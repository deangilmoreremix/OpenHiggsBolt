package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The general audio endpoint sends everything as free-form {@code parameters} (request options). MuAPI speech
 * reads the typed fields, so move them across before validation. Both the app names and MuAPI's own names
 * (prompt, voice_id) are accepted.
 */
public final class MuapiSpeechParameters {
    private MuapiSpeechParameters() { }

    public static void lift(AiModelConfigVo config, MediaAudioGenerateRequest request) {
        if (config == null || !Muapi.PROTOCOL_SPEECH.equals(config.getProtocol()) || request.getOptions() == null
                || MuapiCatalog.has(config.getModelCode())) return;
        Map<String, Object> options = new LinkedHashMap<>(request.getOptions());
        String text = text(options, "ttsText", "prompt");
        if (text != null) request.setTtsText(text);
        String voice = text(options, "voiceCode", "voice_id");
        if (voice != null) request.setVoiceCode(voice);
        String emotion = text(options, "emotion");
        if (emotion != null) request.setEmotion(emotion);
        String format = text(options, "audioFormat", "format");
        if (format != null) request.setAudioFormat(format);
        Integer rate = number(options, "speechRate");
        if (rate != null) request.setSpeechRate(rate);
        Integer pitch = number(options, "pitch");
        if (pitch != null) request.setPitch(pitch);
        request.setOptions(options.isEmpty() ? null : options);
    }

    private static String text(Map<String, Object> options, String... names) {
        String found = null;
        for (String name : names) {
            Object value = options.remove(name);
            if (value == null) continue;
            if (!(value instanceof String string)) throw new ServiceException("参数错误");
            if (found == null && !string.isBlank()) found = string;
        }
        return found;
    }

    private static Integer number(Map<String, Object> options, String name) {
        Object value = options.remove(name);
        if (value == null) return null;
        if (value instanceof Number number && number.doubleValue() == number.intValue()) return number.intValue();
        throw new ServiceException("参数错误");
    }
}
