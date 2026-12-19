package com.workbench.api.security;

/**
 * 当前调用者（从 JWT 解出，放进 SecurityContext 供 Controller 使用）。
 */
public record Caller(Long userId, String username, String role) {

    public boolean isAdmin() {
        return "admin".equals(role);
    }
}
