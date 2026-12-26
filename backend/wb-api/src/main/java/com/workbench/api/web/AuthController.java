package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.api.security.JwtService;
import com.workbench.application.auth.AuthService;
import com.workbench.domain.user.User;
import com.workbench.infra.sys.SysUserJpa;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 注册 / 登录 / 当前用户。首个注册用户自动成为 admin。 */
@RestController
public class AuthController {

    private final AuthService auth;
    private final JwtService jwt;
    private final SysUserJpa sysUsers;

    public AuthController(AuthService auth, JwtService jwt, SysUserJpa sysUsers) {
        this.auth = auth;
        this.jwt = jwt;
        this.sysUsers = sysUsers;
    }

    /** 注册成功即返回 token（顺畅进工作台）。 */
    @PostMapping("/api/auth/register")
    public Map<String, Object> register(@RequestBody Map<String, String> body) {
        User u = auth.register(body.get("username"), body.get("password"), body.get("displayName"));
        return session(u);
    }

    @PostMapping("/api/auth/login")
    public Map<String, Object> login(@RequestBody Map<String, String> body) {
        User u = auth.login(body.get("username"), body.get("password"));
        // 后台删除（del_flag=2）或停用（status=1）的账号，场景端同步拒绝登录；
        // 场景自注册用户在 sys_user 无行，视为正常放行
        sysUsers.findFirstByUserNameOrderByUserIdDesc(u.username()).ifPresent(su -> {
            if (!"0".equals(su.delFlag)) {
                throw new IllegalArgumentException("账号已被删除，无法登录");
            }
            if (com.workbench.common.constant.Constants.DISABLE.equals(su.status)) {
                throw new IllegalArgumentException("账号已被停用，请联系管理员");
            }
        });
        return session(u);
    }

    @GetMapping("/api/auth/me")
    public Map<String, Object> me(org.springframework.security.core.Authentication authentication) {
        Caller c = JwtAuthFilter.callerOf(authentication);
        User u = auth.me(c.userId());
        return publicView(u);
    }

    private Map<String, Object> session(User u) {
        return Map.of(
                "token", jwt.issue(u.id(), u.username(), u.role()),
                "user", publicView(u));
    }

    private static Map<String, Object> publicView(User u) {
        return Map.of(
                "id", u.id(),
                "username", u.username(),
                "role", u.role(),
                "displayName", u.displayName() == null ? u.username() : u.displayName());
    }
}
