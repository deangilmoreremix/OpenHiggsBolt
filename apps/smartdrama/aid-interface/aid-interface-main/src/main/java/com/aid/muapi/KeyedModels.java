package com.aid.muapi;

import cn.hutool.core.util.StrUtil;
import com.aid.aid.domain.AidAiModel;
import com.aid.aid.domain.AidAiProvider;
import com.aid.aid.domain.AidUserAiConfig;
import com.aid.aid.service.IAidAiModelService;
import com.aid.aid.service.IAidAiProviderService;
import com.aid.aid.service.IAidUserAiConfigService;
import com.aid.common.utils.SecurityUtils;
import com.aid.upgrade.gateway.OfficialGatewayConfig;
import com.aid.upgrade.gateway.OfficialGatewayConfigProvider;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Set;

/**
 * Which models a list may offer: MuAPI (the user's own key), and others only when a key for them is actually
 * configured. A provider seeded without any key would fail on submit, so it is not shown.
 */
@Component
@RequiredArgsConstructor
public class KeyedModels {
    private final IAidAiProviderService providers;
    private final IAidAiModelService models;
    private final IAidUserAiConfigService userConfigs;
    private final OfficialGatewayConfigProvider gateway;

    /** Providers that can be called for the signed-in user. */
    public Set<Long> providerIds() {
        OfficialGatewayConfig official = gateway.getConfig();
        boolean officialKey = official != null && official.isEnabled() && StrUtil.isNotBlank(official.getApiKey());
        Set<Long> ids = new HashSet<>();
        for (AidAiProvider provider : providers.list(Wrappers.<AidAiProvider>lambdaQuery()
                .select(AidAiProvider::getId, AidAiProvider::getProviderCode, AidAiProvider::getApiKey))) {
            if (Muapi.isMuapi(provider.getProviderCode()) || StrUtil.isNotBlank(provider.getApiKey()) || officialKey) {
                ids.add(provider.getId());
            }
        }
        Long userId = currentUser();
        if (userId != null) {
            userConfigs.list(Wrappers.<AidUserAiConfig>lambdaQuery().eq(AidUserAiConfig::getUserId, userId)
                            .eq(AidUserAiConfig::getDelFlag, "0").eq(AidUserAiConfig::getIsEnable, "0"))
                    .stream().filter(config -> StrUtil.isNotBlank(config.getCustomApiKey()))
                    .forEach(config -> ids.add(config.getProviderId()));
        }
        return ids;
    }

    /** Models with their own saved connection, whatever the provider holds. */
    public Set<Long> dedicatedModelIds() {
        Set<Long> ids = new HashSet<>();
        models.list(Wrappers.<AidAiModel>lambdaQuery().select(AidAiModel::getId)
                .eq(AidAiModel::getDedicatedConnectionEnabled, true)).forEach(model -> ids.add(model.getId()));
        return ids;
    }

    private static Long currentUser() {
        try {
            return SecurityUtils.getUserId();
        } catch (RuntimeException notSignedIn) {
            return null;
        }
    }
}
