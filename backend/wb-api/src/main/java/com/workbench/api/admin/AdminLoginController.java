package com.workbench.api.admin;

import cn.dev33.satoken.annotation.SaIgnore;
import cn.dev33.satoken.stp.StpUtil;
import com.workbench.common.constant.Constants;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.common.model.LoginUser;
import com.workbench.infra.sys.SysMenuEntity;
import com.workbench.infra.sys.SysUserEntity;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 后台登录 / 当前用户 / 动态路由（对齐 personal-work SysLoginController）。
 * 路径无 /api 前缀，与朋友前端约定一致；vite 可把 /login 等代理到后端。
 */
@RestController
public class AdminLoginController {

    private final SysUserService users;
    private final SysMenuService menus;
    private final OperLogService operLogs;

    public AdminLoginController(SysUserService users, SysMenuService menus, OperLogService operLogs) {
        this.users = users;
        this.menus = menus;
        this.operLogs = operLogs;
    }

    public record LoginBody(String username, String password) {}

    @SaIgnore
    @PostMapping("/login")
    public R<Map<String, String>> login(@RequestBody LoginBody body, HttpServletRequest request) {
        if (body == null || body.username() == null || body.username().isBlank()) {
            throw new ServiceException("用户名或手机号不能为空");
        }
        String account = body.username().trim();
        // 支持用户名或 11 位手机号登录
        SysUserEntity user = users.selectByLoginAccount(account);
        if (user == null || !SecurityUtils.matchesPassword(body.password(), user.password)) {
            try { operLogs.recordLogin(account, clientIp(request), "1", "用户不存在/密码错误"); } catch (Exception ignored) {}
            throw new ServiceException("用户不存在/密码错误");
        }
        if (Constants.DISABLE.equals(user.status)) {
            throw new ServiceException("账号已停用");
        }
        // 仅 admin 备注或用户名 admin 可进后台（M0）；后续接角色菜单
        if (!users.isAdminRemark(user) && !"admin".equalsIgnoreCase(user.userName)) {
            // 允许所有正常用户登录后台看只读菜单；按钮 perms 后续收紧
        }
        StpUtil.login(user.userId);
        LoginUser lu = new LoginUser();
        lu.setUserId(user.userId);
        lu.setUsername(user.userName);
        lu.setNickname(user.nickName);
        lu.setRole(users.isAdminRemark(user) || "admin".equalsIgnoreCase(user.userName) ? "admin" : "user");
        lu.setLoginIp(clientIp(request));
        lu.setLoginTime(LocalDateTime.now());
        SecurityUtils.setLoginUser(lu);
        try { operLogs.recordLogin(user.userName, clientIp(request), "0", "登录成功"); } catch (Exception ignored) {}
        return R.ok(Map.of("token", StpUtil.getTokenValue()));
    }

    @PostMapping("/logout")
    public R<Void> logout() {
        try { StpUtil.logout(); } catch (Exception ignored) {}
        return R.ok();
    }

    @GetMapping("/getInfo")
    public R<Map<String, Object>> getInfo() {
        LoginUser loginUser = SecurityUtils.getLoginUser();
        Set<String> permissions = menus.selectMenuPerms();
        // 非 admin 只给空权限集（侧栏仍可按路由显示，按钮隐藏）
        if (!"admin".equalsIgnoreCase(loginUser.getRole())) {
            permissions = Set.of();
        }
        Map<String, Object> data = new HashMap<>();
        data.put("user", loginUser);
        data.put("permissions", permissions);
        data.put("roles", List.of(loginUser.getRole()));
        return R.ok(data);
    }

    @GetMapping("/getRouters")
    public R<List<RouterVo>> getRouters() {
        List<SysMenuEntity> tree = menus.selectMenuTreeAll();
        return R.ok(menus.buildMenus(tree));
    }

    private static String clientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) return xff.split(",")[0].trim();
        return request.getRemoteAddr();
    }
}
