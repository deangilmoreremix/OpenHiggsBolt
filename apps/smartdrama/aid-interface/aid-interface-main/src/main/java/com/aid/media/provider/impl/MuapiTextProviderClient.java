package com.aid.media.provider.impl;

import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaTextGenerateRequest;
import com.aid.media.provider.ProviderSubmissionFailures;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.provider.TextFailureBillingPolicy;
import com.aid.media.provider.TextProviderClient;
import com.aid.media.provider.TextProviderFailureEvidence;
import com.aid.media.provider.TextStreamCallbacks;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiTasks;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * claude-sonnet-4-6 on the user's MuAPI account. MuAPI answers by polling, so the whole reply arrives
 * at once; there is no token streaming, image input or tool calling.
 */
@Component
public class MuapiTextProviderClient implements TextProviderClient {
    private final MuapiApi api;
    private final long pollMillis;
    private final long timeoutMillis;

    public MuapiTextProviderClient(MuapiApi api,
                                   @Value("${aid.muapi.text-poll-millis:2000}") long pollMillis,
                                   @Value("${aid.muapi.text-timeout-millis:600000}") long timeoutMillis) {
        this.api = api;
        this.pollMillis = pollMillis;
        this.timeoutMillis = timeoutMillis;
    }

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_TEXT;
    }

    @Override
    public boolean supportsModel(String modelName) {
        return false;
    }

    @Override
    public void validateProviderConfiguration(AiModelConfigVo config, MediaTextGenerateRequest request) {
        Muapi.requireKey(config);
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaTextGenerateRequest request,
                                       Consumer<String> textObserver, Consumer<String> reasoningObserver,
                                       Consumer<String> providerReasoningObserver,
                                       Function<String, String> previewProjector) {
        ProviderSubmitResult result = complete(config, request);
        if (textObserver != null && result.getDirectText() != null) textObserver.accept(result.getDirectText());
        return result;
    }

    @Override
    public void streamChat(AiModelConfigVo config, MediaTextGenerateRequest request, TextStreamCallbacks callbacks) {
        ProviderSubmitResult result = complete(config, request);
        if (result.getDirectText() != null) {
            callbacks.onDelta(result.getDirectText());
            callbacks.onComplete();
        } else {
            callbacks.onFailure(new TextProviderFailureEvidence(result.getSubmissionErrorMessage(),
                    result.getSubmissionHttpStatus(), result.getErrorDetailJson(), null));
        }
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }

    private ProviderSubmitResult complete(AiModelConfigVo config, MediaTextGenerateRequest request) {
        Map<String, Object> payload;
        try {
            Muapi.requireKey(config);
            payload = payload(request);
        } catch (com.aid.common.exception.ServiceException invalid) {
            return TextFailureBillingPolicy.notSentEvidence(invalid.getMessage()).toSubmitResult();
        }
        MuapiApi.Submission sent = api.submit(config, config.getRealModelCode(), payload);
        switch (sent.outcome()) {
            case NOT_SENT:
                return TextFailureBillingPolicy.notSentEvidence(sent.message()).toSubmitResult();
            case HTTP_ERROR:
                return sent.status() < 400 ? ProviderSubmissionFailures.unknownResponse(sent.message())
                        : ProviderSubmissionFailures.httpResponse(sent.status(),
                                "{\"message\":\"" + sent.message() + "\"}", config.getRealModelCode());
            case UNKNOWN:
                return ProviderSubmissionFailures.unknownResponse(sent.message());
            default:
        }
        long deadline = System.currentTimeMillis() + timeoutMillis;
        while (System.currentTimeMillis() < deadline) {
            MuapiApi.Prediction poll = api.poll(config, sent.requestId());
            if (poll.succeeded()) {
                String text = poll.outputs().stream().filter(value -> !MuapiTasks.isUrl(value))
                        .findFirst().orElse(null);
                return text == null ? ProviderSubmissionFailures.reportedFailure("MuAPI returned no text",
                        config.getRealModelCode())
                        : ProviderSubmitResult.builder().directText(text).rawResponse(poll.body()).build();
            }
            if (poll.failed()) {
                return ProviderSubmissionFailures.reportedFailure("MuAPI generation failed: " + poll.error(),
                        config.getRealModelCode());
            }
            try {
                Thread.sleep(pollMillis);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        // The request was accepted and may be billed; report it as unconfirmed, never send it again.
        return ProviderSubmissionFailures.unknownResponse(
                "MuAPI has not finished yet. The request was not sent again");
    }

    private static Map<String, Object> payload(MediaTextGenerateRequest request) {
        List<String> system = new ArrayList<>();
        List<String[]> turns = new ArrayList<>();
        if (request.getMessages() != null) {
            for (MediaTextGenerateRequest.TextMessageItem message : request.getMessages()) {
                StringBuilder text = new StringBuilder(message.getContent() == null ? "" : message.getContent());
                if (message.getParts() != null) {
                    for (MediaTextGenerateRequest.TextContentPart part : message.getParts()) {
                        if (part.getUrl() != null && !part.getUrl().isBlank()) {
                            throw new com.aid.common.exception.ServiceException(
                                    "This model accepts text only, not images or files");
                        }
                        if (part.getText() != null && !part.getText().equals(message.getContent())) {
                            if (!text.isEmpty()) text.append('\n');
                            text.append(part.getText());
                        }
                    }
                }
                if (text.isEmpty()) continue;
                if ("system".equalsIgnoreCase(message.getRole()) || "developer".equalsIgnoreCase(message.getRole())) {
                    system.add(text.toString());
                } else {
                    turns.add(new String[] {"assistant".equalsIgnoreCase(message.getRole()) ? "Assistant" : "User",
                            text.toString()});
                }
            }
        }
        if (request.getPrompt() != null && !request.getPrompt().isBlank()
                && (turns.isEmpty() || !turns.get(turns.size() - 1)[1].equals(request.getPrompt()))) {
            turns.add(new String[] {"User", request.getPrompt()});
        }
        if (turns.isEmpty() && system.isEmpty()) {
            throw new com.aid.common.exception.ServiceException("A prompt is required");
        }
        String prompt = turns.isEmpty() ? String.join("\n\n", system)
                : turns.size() == 1 ? turns.get(0)[1]
                : turns.stream().map(turn -> turn[0] + ": " + turn[1])
                        .collect(java.util.stream.Collectors.joining("\n\n"));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", prompt);
        if (!system.isEmpty() && !turns.isEmpty()) payload.put("system_prompt", String.join("\n\n", system));
        return payload;
    }
}
