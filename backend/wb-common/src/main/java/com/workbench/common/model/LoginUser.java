package com.workbench.common.model;

import java.io.Serial;
import java.io.Serializable;
import java.time.LocalDateTime;

/** 登录用户（Sa-Token Session）。 */
public class LoginUser implements Serializable {
    @Serial private static final long serialVersionUID = 1L;
    public static final String LOGIN_USER_KEY = "loginUser";

    private Long userId;
    private String username;
    private String nickname;
    private String role; // admin | user —— 场景壳兼容
    private String loginIp;
    private LocalDateTime loginTime;

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getLoginIp() { return loginIp; }
    public void setLoginIp(String loginIp) { this.loginIp = loginIp; }
    public LocalDateTime getLoginTime() { return loginTime; }
    public void setLoginTime(LocalDateTime loginTime) { this.loginTime = loginTime; }
}
