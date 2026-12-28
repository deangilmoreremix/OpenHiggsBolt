package com.aid.config.storage;

import cn.hutool.core.util.StrUtil;
import com.aid.aid.service.IAidConfigService;
import com.aid.common.aid.core.service.ConfigService;
import com.aid.common.aid.oss.config.OssConfigManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Fills the "Resource access URL" from the deployment's public address (AID_PUBLIC_URL, set by aid.sh and
 * compose) while nobody has entered one, so that no manual admin step is needed. A saved value always wins.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PublicAddressDefault implements ApplicationRunner {
    private final ConfigService configService;
    private final IAidConfigService aidConfigService;
    private final OssConfigManager ossConfigManager;

    @Value("${AID_PUBLIC_URL:}")
    private String publicUrl;

    @Override
    public void run(ApplicationArguments args) {
        String address = StrUtil.removeSuffix(StrUtil.trimToEmpty(publicUrl), "/");
        if (address.isEmpty()) return;
        Map<String, String> stored = configService.getConfigValues("oss");
        if (stored != null && (StrUtil.isNotBlank(stored.get("resourceAccessDomain"))
                || StrUtil.isNotBlank(stored.get("cdnDomain")) || StrUtil.isNotBlank(stored.get("cosCdnDomain"))
                || StrUtil.isNotBlank(stored.get("localDomain"))
                || !"local".equalsIgnoreCase(StrUtil.blankToDefault(stored.get("uploadMode"), "local")))) {
            return;
        }
        if (!address.matches("https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?")) {
            log.warn("AID_PUBLIC_URL 格式错误，未写入资源访问地址");
            return;
        }
        try {
            aidConfigService.upsertConfigValue("oss", "resourceAccessDomain", address);
            ossConfigManager.synchronizeConfig();
        } catch (RuntimeException failure) {
            log.error("写入默认资源访问地址失败, error={}", failure.getMessage());
        }
    }
}
