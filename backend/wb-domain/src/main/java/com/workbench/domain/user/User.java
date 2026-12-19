package com.workbench.domain.user;

import java.time.Instant;

/**
 * 用户（角色制：admin 看全部个人数据，user 只看自己的）。
 * passwordHash 只在领域内流转，API 层永不出境。
 */
public record User(
        Long id,
        String username,
        String passwordHash,
        String role,          // admin / user
        String displayName,
        Instant createdAt
) {
    public boolean isAdmin() {
        return "admin".equals(role);
    }
}
