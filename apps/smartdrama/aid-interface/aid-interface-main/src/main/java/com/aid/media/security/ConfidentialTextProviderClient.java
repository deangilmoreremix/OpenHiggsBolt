package com.aid.media.security;

import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaTextGenerateRequest;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.provider.TextProviderClient;
import com.aid.media.provider.TextProviderFailureEvidence;
import com.aid.media.provider.TextStreamCallbacks;
import com.aid.media.provider.impl.DeepSeekFimTextProviderClient;
import com.aid.media.provider.impl.MinimaxH3ContextIrClient;
import org.springframework.beans.BeanUtils;
import com.alibaba.fastjson2.JSONObject;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;

/**
 * Request instructions enforce confidentiality; this adapter only separates public transport data.
 * It is also the single point every text call passes, so the output-language instruction is added here.
 */
public final class ConfidentialTextProviderClient implements TextProviderClient {
    static final String OUTPUT_LANGUAGE_INSTRUCTION = """
            [Output language]
            Write all natural-language content you produce (story text, dialogue, narration, descriptions, names you \
            invent, image and video prompts, summaries and replies) in English, even where these instructions or their \
            examples are in Chinese. Keep JSON field names, tags, section headings, format markers, placeholders and \
            any fixed or enumerated values the instructions require exactly as specified, including Chinese ones. Copy \
            text quoted from source material or matched against it verbatim. If the user explicitly asks for another \
            output language, use that language.""";

    private final TextProviderClient delegate;
    private ConfidentialTextProviderClient(TextProviderClient delegate) { this.delegate = delegate; }
    public static TextProviderClient wrap(TextProviderClient client) {
        return client instanceof ConfidentialTextProviderClient ? client : new ConfidentialTextProviderClient(client);
    }
    @Override public ProviderTaskResult query(AiModelConfigVo c, String id) { return delegate.query(c, id); }
    @Override public String protocol() { return delegate.protocol(); }
    @Override public boolean supportsProtocol(String p) { return delegate.supportsProtocol(p); }
    @Override public boolean supportsModel(String p) { return delegate.supportsModel(p); }
    @Override public boolean supportsNativeNonStream(MediaTextGenerateRequest r) { return delegate.supportsNativeNonStream(r); }
    @Override public boolean supportsNativeJsonSchema() { return delegate.supportsNativeJsonSchema(); }
    @Override public boolean supportsNativeToolCalling() { return delegate.supportsNativeToolCalling(); }
    @Override public void validateRequest(AiModelConfigVo c, MediaTextGenerateRequest r) { delegate.validateRequest(c, r); }
    @Override public void validateProviderConfiguration(AiModelConfigVo c, MediaTextGenerateRequest r) { delegate.validateProviderConfiguration(c, r); }
    @Override public void validateNativeNonStream(MediaTextGenerateRequest r) { delegate.validateNativeNonStream(r); }

    @Override public ProviderSubmitResult chatSync(AiModelConfigVo c, MediaTextGenerateRequest r) {
        ProviderSubmitResult result = delegate.chatSync(c, inEnglish(r));
        if (result == null) return null;
        if (!Boolean.TRUE.equals(r.getIncludeReasoning())) result.setDirectReasoning(null);
        if (result.getDirectText() != null || result.getToolMessage() != null)
            result.setRawResponse(frameReceipt(result.getRawResponse()));
        return result;
    }

    @Override public void streamChat(AiModelConfigVo config, MediaTextGenerateRequest request,
                                     TextStreamCallbacks downstream) throws IOException {
        delegate.streamChat(config, inEnglish(request), new TextStreamCallbacks() {
            private boolean ended;
            @Override public void onResponseBody(AutoCloseable body) { downstream.onResponseBody(body); }
            @Override public void onProtocolFrame(com.fasterxml.jackson.databind.JsonNode frame) { downstream.onProtocolFrame(frame); }
            @Override public void onProtocolEndMarker() { downstream.onProtocolEndMarker(); }
            @Override public void onDelta(String delta) { downstream.onDelta(delta); }
            @Override public void onProviderReasoningDelta(String delta) {
                if (Boolean.TRUE.equals(request.getIncludeReasoning())) downstream.onProviderReasoningDelta(delta);
            }
            @Override public void onPublicReasoningSummaryDelta(String delta) {
                if (Boolean.TRUE.equals(request.getIncludeReasoning())) downstream.onPublicReasoningSummaryDelta(delta);
            }
            @Override public void onToolMessage(MediaTextGenerateRequest.TextMessageItem message) {
                downstream.onToolMessage(message);
            }
            @Override public void onSseDataLine(String line) {
                String preview = downstream.projectPublicTextPreview(line);
                if (preview != null && !preview.isEmpty()) downstream.onPublicTextPreviewDelta(preview);
                downstream.onSseDataLine(frameReceipt(line));
            }
            @Override public void onUsage(java.util.Map<String, Object> usage) { downstream.onUsage(usage); }
            @Override public void onError(String error, Throwable cause) {
                if (ended) return; ended = true; downstream.onError(error, cause);
            }
            @Override public void onFailure(TextProviderFailureEvidence failure) {
                if (ended) return; ended = true; downstream.onFailure(failure);
            }
            @Override public void onComplete() {
                if (ended) return; ended = true; downstream.onComplete();
            }
        });
    }

    /** Returns a copy for the upstream call; the caller's request (billing, digests, retries) is not changed. */
    private MediaTextGenerateRequest inEnglish(MediaTextGenerateRequest request) {
        // Completion-style protocols have no instruction slot; extra text would become part of the document.
        if (request == null || delegate instanceof DeepSeekFimTextProviderClient
                || delegate instanceof MinimaxH3ContextIrClient) return request;
        MediaTextGenerateRequest copy = new MediaTextGenerateRequest();
        BeanUtils.copyProperties(request, copy);
        var messages = request.getMessages();
        if (messages == null || messages.isEmpty()) {
            if (request.getPrompt() != null && !request.getPrompt().isBlank()) {
                copy.setPrompt(request.getPrompt() + "\n\n" + OUTPUT_LANGUAGE_INSTRUCTION);
            }
            return copy;
        }
        var updated = new ArrayList<>(messages);
        for (int i = 0; i < updated.size(); i++) {
            var item = updated.get(i);
            if (item != null && "system".equals(item.getRole()) && item.getContent() != null
                    && (item.getParts() == null || item.getParts().isEmpty())) {
                var system = new MediaTextGenerateRequest.TextMessageItem();
                BeanUtils.copyProperties(item, system);
                system.setContent(item.getContent() + "\n\n" + OUTPUT_LANGUAGE_INSTRUCTION);
                updated.set(i, system);
                copy.setMessages(updated);
                return copy;
            }
        }
        var system = new MediaTextGenerateRequest.TextMessageItem();
        system.setRole("system");
        system.setContent(OUTPUT_LANGUAGE_INSTRUCTION);
        updated.add(0, system);
        copy.setMessages(updated);
        return copy;
    }

    private static String frameReceipt(String line) {
        if (line == null) return "";
        try {
            String digest = java.util.HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(line.getBytes(StandardCharsets.UTF_8)));
            return JSONObject.of("protectionVersion", PromptConfidentialityPolicy.VERSION, "frameSha256", digest).toJSONString();
        } catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
}
