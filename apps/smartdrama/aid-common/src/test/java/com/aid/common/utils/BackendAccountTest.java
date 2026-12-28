package com.aid.common.utils;

import com.aid.common.core.domain.entity.SysRole;
import com.aid.common.core.domain.entity.SysUser;
import org.junit.jupiter.api.Test;


import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The rule the admin console login uses to refuse creator accounts. */
class BackendAccountTest {

    private static SysUser user(Long userId, Long... roleIds) {
        SysUser user = new SysUser();
        user.setUserId(userId);
        user.setRoles(java.util.Arrays.stream(roleIds).map(SysRole::new).toList());
        return user;
    }

    @Test
    void creatorAccountsAreNotBackendAccounts() {
        assertFalse(SecurityUtils.isBackendAccount(user(50L, 2L)));
        assertFalse(SecurityUtils.isBackendAccount(user(50L)));
        assertTrue(SecurityUtils.isBackendAccount(user(1L)));
        assertTrue(SecurityUtils.isBackendAccount(user(50L, 2L, 3L)));
    }
}
