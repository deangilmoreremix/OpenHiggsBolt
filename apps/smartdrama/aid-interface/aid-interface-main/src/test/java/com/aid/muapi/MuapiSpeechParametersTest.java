package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaAudioGenerateRequest;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class MuapiSpeechParametersTest {

    @Test
    void movesGeneralAudioParametersOntoTheSpeechRequest() {
        MediaAudioGenerateRequest request = request(Map.of("prompt", "Hi", "voice_id", "English_CalmWoman", "pitch", 2));
        MuapiSpeechParameters.lift(config(Muapi.PROTOCOL_SPEECH), request);
        assertEquals("Hi", request.getTtsText());
        assertEquals("English_CalmWoman", request.getVoiceCode());
        assertEquals(2, request.getPitch());
        assertNull(request.getOptions());
    }

    @Test
    void leavesOtherProtocolsAloneAndRefusesWrongTypes() {
        MediaAudioGenerateRequest request = request(Map.of("prompt", "Hi"));
        MuapiSpeechParameters.lift(config("minimax-music"), request);
        assertNull(request.getTtsText());
        assertEquals("Hi", request.getOptions().get("prompt"));
        assertThrows(ServiceException.class,
                () -> MuapiSpeechParameters.lift(config(Muapi.PROTOCOL_SPEECH), request(Map.of("ttsText", 5))));
    }

    private static AiModelConfigVo config(String protocol) {
        AiModelConfigVo config = new AiModelConfigVo();
        config.setProtocol(protocol);
        return config;
    }

    private static MediaAudioGenerateRequest request(Map<String, Object> options) {
        MediaAudioGenerateRequest request = new MediaAudioGenerateRequest();
        request.setOptions(new LinkedHashMap<>(options));
        return request;
    }
}
