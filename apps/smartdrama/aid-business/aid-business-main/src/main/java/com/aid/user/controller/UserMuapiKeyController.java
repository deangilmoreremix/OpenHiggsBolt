package com.aid.user.controller;

import com.aid.common.core.controller.BaseController;
import com.aid.common.core.domain.AjaxResult;
import com.aid.common.utils.SecurityUtils;
import com.aid.aid.domain.AidUserSocial;
import com.aid.aid.mapper.AidUserSocialMapper;
import com.aid.auth.strategy.impl.ClerkLoginStrategy;
import com.aid.muapi.MuapiKeyService;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.ToString;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

    private final MuapiKeyService keys;
    private final AidUserSocialMapper socials;

    @Data
    public static class SaveRequest {
        @ToString.Exclude
        private String apiKey;
    }

    @GetMapping("/status")
    public AjaxResult status() {
        return view(SecurityUtils.getUserId());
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
        keys.save(userId, request.getApiKey());
        return view(userId);
    }

    @PostMapping("/remove")
    public AjaxResult remove() {
        Long userId = SecurityUtils.getUserId();
        keys.remove(userId);
        return view(userId);
    }

    private AjaxResult view(Long userId) {
        Date savedAt = keys.savedAt(userId);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("configured", savedAt != null);
        data.put("updatedAt", savedAt);
        return AjaxResult.success(data);
    }
}
