package com.aid.user.controller;

import com.aid.common.core.controller.BaseController;
import com.aid.common.core.domain.AjaxResult;
import com.aid.common.utils.SecurityUtils;
import com.aid.aid.domain.AidUserSocial;
import com.aid.aid.mapper.AidUserSocialMapper;
import com.aid.auth.strategy.impl.ClerkLoginStrategy;
import com.aid.muapi.MuapiKeyService;
import com.aid.muapi.MuapiSiteKey;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.ToString;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The signed-in user's own MuAPI key. Write only: no endpoint returns it.
 * Paths containing "/muapi-key" are excluded from diagnostic request capture. Do not add @Log here.
 */
@Tag(name = "MuAPI key", description = "Bring your own MuAPI key")
@RestController
@RequestMapping("/api/user/muapi-key")
@RequiredArgsConstructor
public class UserMuapiKeyController extends BaseController {

    private static final String SITE_MANAGED = "请在主站的 API Key 窗口中修改此密钥";

    private final MuapiKeyService keys;
    private final AidUserSocialMapper socials;
    private final MuapiSiteKey siteKey;

    @Data
    public static class SaveRequest {
        @ToString.Exclude
        private String apiKey;
    }

    @GetMapping("/status")
    public AjaxResult status() {
        return view(SecurityUtils.getUserId());
    }

    /** Re-reads the key saved on the user's site, using their current Clerk session token. */
    @PostMapping("/sync")
    public AjaxResult sync(@RequestHeader("X-Clerk-Token") String clerkToken) {
        Long userId = SecurityUtils.getUserId();
        siteKey.sync(clerkToken, userId);
        return view(userId);
    }

    @PostMapping("/save")
    public AjaxResult save(@RequestBody SaveRequest request) {
        Long userId = SecurityUtils.getUserId();
        // A key may only be attached to an account that signs in through Clerk.
        if (socials.selectCount(Wrappers.<AidUserSocial>lambdaQuery()
                .eq(AidUserSocial::getUserId, userId)
                .eq(AidUserSocial::getPlatformSource, ClerkLoginStrategy.TYPE)) == 0) {
            return AjaxResult.error("请使用主站账号登录后再保存 MuAPI 密钥");
        }
        if (keys.fromSite(userId)) {
            return AjaxResult.error(SITE_MANAGED);
        }
        keys.save(userId, request.getApiKey());
        return view(userId);
    }

    @PostMapping("/remove")
    public AjaxResult remove() {
        Long userId = SecurityUtils.getUserId();
        if (keys.fromSite(userId)) {
            return AjaxResult.error(SITE_MANAGED);
        }
        keys.remove(userId);
        return view(userId);
    }

    private AjaxResult view(Long userId) {
        Date savedAt = keys.savedAt(userId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("configured", savedAt != null);
        data.put("updatedAt", savedAt);
        data.put("fromSite", keys.fromSite(userId));
        return AjaxResult.success(data);
    }
}
