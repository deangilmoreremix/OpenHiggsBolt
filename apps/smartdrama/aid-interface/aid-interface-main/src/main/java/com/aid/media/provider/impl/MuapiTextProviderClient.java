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
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * claude-sonnet-4-6 on the user's MuAPI account. MuAPI answers by polling, so the whole reply arrives
 * at once (one delta, no token streaming) and there is no image input. The endpoint takes only a prompt and
 * a system prompt, so function tools are described in the system prompt and a JSON reply is read back as
 * one tool call.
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
    public boolean supportsNativeToolCalling() {
        return true;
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
        if (textObserver != null && result.getDirectText() != null && !result.getDirectText().isEmpty()) {
            textObserver.accept(result.getDirectText());
        }
        return result;
    }

    @Override
    public void streamChat(AiModelConfigVo config, MediaTextGenerateRequest request, TextStreamCallbacks callbacks) {
        ProviderSubmitResult result = complete(config, request);
        if (result.getDirectText() != null) {
            if (!result.getDirectText().isEmpty()) callbacks.onDelta(result.getDirectText());
            if (result.getToolMessage() != null) callbacks.onToolMessage(result.getToolMessage());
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
                return text == null ? ProviderSubmissionFailures.reportedFailure("MuAPI 未返回文本",
                        config.getRealModelCode())
                        : reply(request, text, poll.body());
            }
            if (poll.failed()) {
                return ProviderSubmissionFailures.reportedFailure("MuAPI 生成失败：" + poll.error(),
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
                "MuAPI 尚未完成生成，请求未重复发送");
    }

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern CALL = Pattern.compile("\\{\\s*\"tool_call\"\\s*:");

    private static boolean hasTools(MediaTextGenerateRequest request) {
        return request.getOptions() != null && request.getOptions().get("tools") instanceof List<?> tools
                && !tools.isEmpty();
    }

    /** A reply holding {"tool_call":{...}} becomes one tool call; anything else stays ordinary text. */
    private static ProviderSubmitResult reply(MediaTextGenerateRequest request, String text, String raw) {
        ProviderSubmitResult.ProviderSubmitResultBuilder plain = ProviderSubmitResult.builder()
                .directText(text).rawResponse(raw);
        if (!hasTools(request)) return plain.build();
        Matcher found = CALL.matcher(text);
        if (!found.find()) return plain.build();
        JsonNode call;
        try (JsonParser parser = JSON.getFactory().createParser(text.substring(found.start()))) {
            call = JSON.<JsonNode>readTree(parser).path("tool_call");
        } catch (IOException broken) {
            return plain.build();
        }
        String name = call.path("name").asText("");
        JsonNode arguments = call.path("arguments");
        if (name.isEmpty()) return plain.build();
        String before = text.substring(0, found.start()).replaceAll("```(json)?\\s*$", "").trim();
        MediaTextGenerateRequest.TextMessageItem message = new MediaTextGenerateRequest.TextMessageItem();
        message.setRole("assistant");
        message.setContent(before);
        MediaTextGenerateRequest.TextToolCall toolCall = new MediaTextGenerateRequest.TextToolCall();
        toolCall.setId("call_" + UUID.randomUUID().toString().replace("-", ""));
        toolCall.setName(name);
        toolCall.setArguments(arguments.isTextual() ? arguments.asText()
                : arguments.isMissingNode() || arguments.isNull() ? "{}" : arguments.toString());
        message.setToolCalls(List.of(toolCall));
        return ProviderSubmitResult.builder().directText(before).toolMessage(message).rawResponse(raw).build();
    }

    private static String toolInstructions(MediaTextGenerateRequest request) {
        String tools;
        try {
            tools = JSON.writeValueAsString(request.getOptions().get("tools"));
        } catch (IOException invalid) {
            throw new com.aid.common.exception.ServiceException("工具结果无效");
        }
        return "You can call the functions listed below. To call one, reply with only this JSON and nothing else: "
                + "{\"tool_call\":{\"name\":\"<function name>\",\"arguments\":{...}}}. Call at most one function "
                + "per reply; its result will be given to you in the next turn. Use only the listed names, with "
                + "arguments matching that function's parameters schema. "
                + ("required".equals(request.getOptions().get("tool_choice"))
                        ? "You must reply with a function call."
                        : "When no function is needed, reply in plain text.")
                + "\nFunctions:\n" + tools;
    }

    private static Map<String, Object> payload(MediaTextGenerateRequest request) {
        List<String> system = new ArrayList<>();
        List<String[]> turns = new ArrayList<>();
        Map<String, String> calledNames = new LinkedHashMap<>();
        if (request.getMessages() != null) {
            for (MediaTextGenerateRequest.TextMessageItem message : request.getMessages()) {
                StringBuilder text = new StringBuilder(message.getContent() == null ? "" : message.getContent());
                if (message.getParts() != null) {
                    for (MediaTextGenerateRequest.TextContentPart part : message.getParts()) {
                        if (part.getUrl() != null && !part.getUrl().isBlank()) {
                            throw new com.aid.common.exception.ServiceException(
                                    "该模型仅支持文本，不支持图片或文件");
                        }
                        if (part.getText() != null && !part.getText().equals(message.getContent())) {
                            if (!text.isEmpty()) text.append('\n');
                            text.append(part.getText());
                        }
                    }
                }
                if (message.getToolCalls() != null) {
                    for (MediaTextGenerateRequest.TextToolCall call : message.getToolCalls()) {
                        calledNames.put(call.getId(), call.getName());
                        if (!text.isEmpty()) text.append('\n');
                        text.append("{\"tool_call\":{\"name\":\"").append(call.getName())
                                .append("\",\"arguments\":").append(call.getArguments()).append("}}");
                    }
                }
                if ("tool".equalsIgnoreCase(message.getRole())) {
                    turns.add(new String[] {"Function result (" + calledNames.getOrDefault(message.getToolCallId(),
                            "unknown") + ")", text.toString()});
                    continue;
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
            throw new com.aid.common.exception.ServiceException("请输入提示词");
        }
        String prompt = turns.isEmpty() ? String.join("\n\n", system)
                : turns.size() == 1 && "User".equals(turns.get(0)[0]) ? turns.get(0)[1]
                : turns.stream().map(turn -> turn[0] + ": " + turn[1])
                        .collect(java.util.stream.Collectors.joining("\n\n"));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", prompt);
        List<String> instructions = new ArrayList<>();
        if (!turns.isEmpty()) instructions.addAll(system);
        if (hasTools(request)) instructions.add(toolInstructions(request));
        if (!instructions.isEmpty()) payload.put("system_prompt", String.join("\n\n", instructions));
        return payload;
    }
}
