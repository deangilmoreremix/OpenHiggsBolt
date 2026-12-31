package com.aid.auth.controller;

import com.aid.auth.clerk.ClerkSettings;
import com.aid.auth.domain.dto.LoginRequest;
import com.aid.auth.service.AuthService;
import com.aid.auth.strategy.impl.ClerkLoginStrategy;
import com.aid.common.annotation.Anonymous;
import com.aid.common.core.domain.AjaxResult;
import com.aid.muapi.MuapiSiteKey;
import jakarta.annotation.Resource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Sign-in through an external Clerk instance.
 */
@RestController
@RequestMapping("/auth/clerk")
public class ClerkAuthController {

    @Resource
    private ClerkSettings settings;
    @Resource
    private AuthService authService;
    @Resource
    private MuapiSiteKey siteKey;

    /** Public settings for the web app. Secret keys are never included. */
    @Anonymous
    @GetMapping("/config")
    public AjaxResult config() {
        List<Map<String, Object>> instances = settings.getInstances().stream()
                .map(i -> Map.<String, Object>of(
                        "publishableKey", i.publishableKey(),
                        "signInUrl", i.signInUrl(),
                        "upgradeUrl", i.upgradeUrl(),
                        "origins", i.origins()))
                .toList();
        return AjaxResult.success(Map.of("enabled", settings.isEnabled(), "instances", instances,
                "sessionMaxMinutes", settings.getSessionMaxMinutes()));
    }

    /** Exchanges a Clerk session token for an AID token. The AID session ends after sessionMaxMinutes. */
    @Anonymous
    @PostMapping("/login")
    public AjaxResult login(@RequestHeader("X-Clerk-Token") String clerkToken) {
        LoginRequest request = new LoginRequest();
        request.setLoginType(ClerkLoginStrategy.TYPE);
        request.setAccessToken(clerkToken);
        Object session;
        try {
            session = authService.login(request);
        } catch (DuplicateKeyException firstSignInRace) {
            session = authService.login(request);
        }
        // Never fails the sign-in: see MuapiSiteKey.
        siteKey.sync(clerkToken, null);
        return AjaxResult.success(session);
    }

    /** Deletes the signed-in account. The current Clerk session token confirms it is the same person. */
    @PostMapping("/cancel")
    public AjaxResult cancel(@RequestHeader("X-Clerk-Token") String clerkToken) {
        authService.cancelClerkAccount(clerkToken);
        return AjaxResult.success("账号已注销");
    }
}
