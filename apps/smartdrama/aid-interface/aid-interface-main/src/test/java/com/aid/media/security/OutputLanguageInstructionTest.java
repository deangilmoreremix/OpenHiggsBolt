package com.aid.media.security;

import com.aid.media.dto.MediaTextGenerateRequest;
import com.aid.media.provider.TextProviderClient;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class OutputLanguageInstructionTest {

    @Test
    void addsInstructionUpstreamWithoutChangingTheCallersRequest() {
        TextProviderClient delegate = mock(TextProviderClient.class);
        MediaTextGenerateRequest request = new MediaTextGenerateRequest();
        var system = new MediaTextGenerateRequest.TextMessageItem();
        system.setRole("system");
        system.setContent("rules");
        request.setMessages(List.of(system));

        ConfidentialTextProviderClient.wrap(delegate).chatSync(null, request);

        var sent = ArgumentCaptor.forClass(MediaTextGenerateRequest.class);
        verify(delegate).chatSync(any(), sent.capture());
        assertTrue(sent.getValue().getMessages().get(0).getContent()
                .endsWith(ConfidentialTextProviderClient.OUTPUT_LANGUAGE_INSTRUCTION));
        assertEquals("rules", request.getMessages().get(0).getContent());
    }
}
