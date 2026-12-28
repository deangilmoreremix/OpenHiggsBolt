package com.aid.auth.clerk;

import com.alibaba.fastjson2.JSON;
import com.aid.common.core.domain.AjaxResult;
import com.aid.common.utils.ServletUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * With Clerk sign-in on, closes AID's own creator sign-in, registration, code and credential endpoints.
 * Matches the handler mapping, not the raw URL. The admin console's /login is not listed.
 */
@Component
public class ClerkModeInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    private final ClerkSettings settings;

    public ClerkModeInterceptor(ClerkSettings settings) {
        this.settings = settings;
    }

    static boolean isClosed(String pattern) {
        return switch (pattern) {
            case "/auth/login", "/auth/sendCode", "/auth/resetPassword", "/auth/bind", "/auth/unbind",
                 "/auth/cancel", "/register", "/api/user/account/password/set",
                 "/api/user/account/password/change", "/api/user/account/rebind" -> true;
            default -> pattern.startsWith("/auth/wechat/");
        };
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        if (settings.isEnabled()) {
            registry.addInterceptor(this).addPathPatterns("/**").order(Integer.MIN_VALUE);
        }
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (pattern == null || !isClosed(pattern.toString())) {
            return true;
        }
        ServletUtils.renderString(response,
                JSON.toJSONString(AjaxResult.error(403, "账号由主站登录统一管理")));
        return false;
    }
}
