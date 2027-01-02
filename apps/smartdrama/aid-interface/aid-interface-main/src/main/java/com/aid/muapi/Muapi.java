package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;

/** Shared constants and checks for the bring-your-own-key MuAPI provider. */
public final class Muapi {
    public static final String PROVIDER_CODE = "muapi";
    public static final String PROTOCOL_TEXT = "muapi-text";
    public static final String PROTOCOL_IMAGE = "muapi-image";
    public static final String PROTOCOL_VIDEO = "muapi-video";
    public static final String PROTOCOL_SPEECH = "muapi-speech";
    public static final String PROTOCOL_DUBBING = "muapi-dubbing";
    public static final String NO_KEY_MESSAGE =
            "请先在账户设置的“MuAPI 密钥”中添加您的 MuAPI API Key";

    public static final String UNKNOWN_PRICE_TEXT = "MuAPI price unknown";

    private Muapi() { }

    public static boolean isMuapi(String providerCode) {
        return providerCode != null && PROVIDER_CODE.equalsIgnoreCase(providerCode.trim());
    }

    /** Fails before a task is created when the submitting user has no usable key. */
    public static void requireKey(AiModelConfigVo config) {
        if (config != null && isMuapi(config.getProviderCode())
                && (config.getApiKey() == null || config.getApiKey().isBlank())) {
            throw new ServiceException(NO_KEY_MESSAGE);
        }
    }

    /** The user pays MuAPI directly, so SmartDrama credits are never held or charged. */
    public static void makeFree(AiModelConfigVo config) {
        if (config != null && isMuapi(config.getProviderCode())) {
            config.setIsFree(Boolean.TRUE);
            config.setCostCredits(java.math.BigDecimal.ZERO);
            config.setBillingMode("FIXED");
            config.setBillingRuleJson(null);
        }
    }
}
