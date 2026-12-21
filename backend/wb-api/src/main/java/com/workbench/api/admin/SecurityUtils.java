package com.workbench.api.admin;

import cn.dev33.satoken.stp.StpUtil;
import com.workbench.common.exception.ServiceException;
import com.workbench.common.model.LoginUser;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Sa-Token Session 中的登录用户读写。 */
public final class SecurityUtils {
    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder();

    private SecurityUtils() {}

    public static void setLoginUser(LoginUser user) {
        StpUtil.getSession().set(LoginUser.LOGIN_USER_KEY, user);
    }

    public static LoginUser getLoginUser() {
        try {
            Object o = StpUtil.getSession().get(LoginUser.LOGIN_USER_KEY);
            if (o instanceof LoginUser lu) return lu;
        } catch (Exception ignored) {}
        throw new ServiceException(401, "未登录或登录已过期");
    }

    public static boolean matchesPassword(String raw, String hash) {
        return hash != null && ENCODER.matches(raw == null ? "" : raw, hash);
    }
}
