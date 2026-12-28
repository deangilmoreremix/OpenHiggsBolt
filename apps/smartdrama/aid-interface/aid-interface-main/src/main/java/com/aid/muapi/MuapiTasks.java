package com.aid.muapi;

import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.provider.ProviderSubmissionFailures;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;

import java.util.Map;
import java.util.function.Supplier;

/** Maps MuAPI submit and poll outcomes onto the task framework for image, video and speech. */
public final class MuapiTasks {
    private MuapiTasks() { }

    public static ProviderSubmitResult submit(MuapiApi api, AiModelConfigVo config,
                                              Supplier<Map<String, Object>> request) {
        Map<String, Object> payload;
        try {
            Muapi.requireKey(config);
            payload = request.get();
        } catch (com.aid.common.exception.ServiceException invalid) {
            // Nothing has left the server yet.
            throw ProviderSubmissionFailures.notSent(invalid.getMessage());
        }
        MuapiApi.Submission sent = api.submit(config, config.getRealModelCode(), payload);
        return switch (sent.outcome()) {
            case ACCEPTED -> ProviderSubmitResult.builder().providerTaskId(sent.requestId())
                    .rawResponse(sent.body()).build();
            case NOT_SENT -> throw ProviderSubmissionFailures.notSent(sent.message());
            case HTTP_ERROR -> sent.status() < 400
                    ? ProviderSubmissionFailures.unknownResponse(sent.message())
                    : ProviderSubmissionFailures.httpResponse(sent.status(),
                            "{\"message\":\"" + sent.message() + "\"}", config.getRealModelCode());
            case UNKNOWN -> ProviderSubmissionFailures.unknownResponse(sent.message());
        };
    }

    public static ProviderTaskResult query(MuapiApi api, AiModelConfigVo config, String requestId) {
        // config carries the submitting user's key; if it was removed meanwhile the task stays pending.
        MuapiApi.Prediction poll = api.poll(config, requestId);
        ProviderTaskResult.ProviderTaskResultBuilder result = ProviderTaskResult.builder()
                .providerStatus(poll.status()).rawResponse(poll.body());
        String url = poll.outputs().stream().filter(MuapiTasks::isUrl).findFirst().orElse(null);
        if (poll.succeeded() && url != null) {
            // Layer separation is the one request whose every output is wanted: the base picture, then the layers.
            java.util.List<String> urls = String.valueOf(config.getRealModelCode()).contains("layer")
                    ? poll.outputs().stream().filter(MuapiTasks::isUrl).toList() : java.util.List.of(url);
            return result.status("SUCCEEDED").resultUrl(url).resultUrls(urls)
                    .querySuccessful(true).terminalConfirmed(true).build();
        }
        if (poll.succeeded() || poll.failed()) {
            String message = poll.error() == null || poll.error().isBlank()
                    ? "MuAPI 生成失败" : "MuAPI 生成失败：" + poll.error();
            return result.status("FAILED").errorMessage(message)
                    .querySuccessful(true).terminalConfirmed(true).build();
        }
        return result.status("PROCESSING").errorMessage(poll.readable() ? null : poll.error())
                .querySuccessful(poll.readable()).terminalConfirmed(false).build();
    }

    public static boolean isUrl(String value) {
        return value != null && (value.startsWith("https://") || value.startsWith("http://"));
    }
}
