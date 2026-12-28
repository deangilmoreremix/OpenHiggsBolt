package com.aid.auth.strategy.impl;

import cn.hutool.core.util.StrUtil;
import com.aid.aid.domain.AidUserSocial;
import com.aid.aid.mapper.AidUserSocialMapper;
import com.aid.aid.service.IAidConfigService;
import com.aid.auth.clerk.ClerkSettings;
import com.aid.auth.clerk.ClerkTokenVerifier;
import com.aid.auth.domain.dto.LoginRequest;
import com.aid.auth.strategy.LoginStrategy;
import com.aid.auth.util.SilentRegistrationUtils;
import com.aid.common.aid.oss.util.MediaUrlResolver;
import com.aid.common.constant.Constants;
import com.aid.common.core.domain.entity.SysUser;
import com.aid.common.core.domain.model.LoginUser;
import com.aid.common.exception.ServiceException;
import com.aid.common.utils.DateUtils;
import com.aid.common.utils.SecurityUtils;
import com.aid.common.utils.ip.IpUtils;
import com.aid.core.service.ISysUserService;
import com.aid.framework.manager.AsyncManager;
import com.aid.framework.manager.factory.AsyncFactory;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import jakarta.annotation.Resource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sign-in with a Clerk session token. Accounts are keyed by (issuer, sub) in aid_user_social and created
 * on first sign-in. Nothing is ever matched by email or phone, so no existing account can be taken over.
 */
@Component
public class ClerkLoginStrategy implements LoginStrategy {

    public static final String TYPE = "clerk";

    @Resource
    private ClerkSettings settings;
    @Resource
    private ClerkTokenVerifier verifier;
    @Resource
    private AidUserSocialMapper userSocialMapper;
    @Resource
    private ISysUserService sysUserService;
    @Resource
    private IAidConfigService aidConfigService;
    @Resource
    private MediaUrlResolver mediaUrlResolver;

    @Override
    public String getLoginType() {
        return TYPE;
    }

    @Override
    public void validate(LoginRequest request) {
        if (!settings.isEnabled() || StrUtil.isBlank(request.getAccessToken())) {
            throw new ServiceException("不支持的登录方式");
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public LoginUser login(LoginRequest request) {
        ClerkTokenVerifier.Identity identity = verifier.verify(request.getAccessToken());
        verifier.requireAccess(identity);

        String openid = identity.instance().issuer() + "|" + identity.userId();
        if (openid.length() > 128) {
            throw new ServiceException("登录状态验证失败", 401);
        }
        AidUserSocial social = userSocialMapper.selectOne(new LambdaQueryWrapper<AidUserSocial>()
                .eq(AidUserSocial::getPlatformSource, TYPE)
                .eq(AidUserSocial::getOpenid, openid));
        SysUser user;
        if (social == null) {
            user = createUser();
            social = new AidUserSocial();
            social.setUserId(user.getUserId());
            social.setPlatformSource(TYPE);
            social.setOpenid(openid);
            social.setDelFlag("0");
            social.setCreateBy(TYPE);
            social.setCreateTime(DateUtils.getNowDate());
            // A concurrent first sign-in loses on the unique index and rolls back its user.
            userSocialMapper.insert(social);
        } else {
            user = sysUserService.selectUserById(social.getUserId());
            if (user == null || !"0".equals(user.getStatus()) || !"0".equals(user.getDelFlag())
                    || SecurityUtils.isBackendAccount(user)) {
                throw new ServiceException("该账号已停用", 423);
            }
        }

        AsyncManager.me().execute(AsyncFactory.recordLogininfor(
                user.getUserId(), user.getUserName(), Constants.LOGIN_SUCCESS, "Clerk sign-in"));
        sysUserService.updateLoginInfo(user.getUserId(), IpUtils.getIpAddr(), DateUtils.getNowDate());

        LoginUser loginUser = new LoginUser();
        loginUser.setUser(user);
        loginUser.setUserId(user.getUserId());
        loginUser.setSessionDeadline(System.currentTimeMillis() + settings.getSessionMaxMinutes() * 60_000L);
        return loginUser;
    }

    private SysUser createUser() {
        String avatars;
        try {
            avatars = aidConfigService.getConfigValue("default_avatar", "urls");
        } catch (Exception e) {
            avatars = "";
        }
        SysUser user = new SysUser();
        user.setUserName(SilentRegistrationUtils.generateUserName());
        user.setNickName(SilentRegistrationUtils.generateNickname());
        user.setAvatar(mediaUrlResolver.toRelativePath(SilentRegistrationUtils.pickRandomAvatar(avatars)));
        user.setSex("2");
        user.setPassword(SecurityUtils.encryptPassword(SilentRegistrationUtils.generateUnusablePassword()));
        user.setStatus("0");
        user.setDelFlag("0");
        user.setDeptId(SilentRegistrationUtils.DEFAULT_DEPT_ID);
        user.setRoleIds(new Long[]{SilentRegistrationUtils.DEFAULT_ROLE_ID});
        user.setCreateBy(TYPE);
        user.setCreateTime(DateUtils.getNowDate());
        if (sysUserService.insertUser(user) <= 0) {
            throw new ServiceException("账号创建失败");
        }
        return user;
    }
}
