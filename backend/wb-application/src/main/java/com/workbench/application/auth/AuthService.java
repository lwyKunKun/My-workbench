package com.workbench.application.auth;

import com.workbench.domain.user.User;
import com.workbench.domain.user.UserRepository;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.NoSuchElementException;

/**
 * 注册 / 登录用例。
 * 角色规则：首个注册的用户自动成为 admin（不硬编码默认密码），之后均为 user。
 */
@Service
public class AuthService {

    private final UserRepository users;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AuthService(UserRepository users) {
        this.users = users;
    }

    public User register(String username, String password, String displayName) {
        if (username == null || !username.matches("[A-Za-z0-9_-]{2,32}")) {
            throw new IllegalArgumentException("用户名须为 2-32 位字母/数字/_/-");
        }
        if (password == null || password.length() < 6) {
            throw new IllegalArgumentException("密码至少 6 位");
        }
        if (users.findByUsername(username).isPresent()) {
            throw new IllegalStateException("用户名已被占用");
        }
        String role = users.count() == 0 ? "admin" : "user";
        return users.save(new User(null, username, encoder.encode(password),
                role, displayName == null || displayName.isBlank() ? username : displayName,
                Instant.now()));
    }

    public User login(String username, String password) {
        User u = users.findByUsername(username)
                .orElseThrow(() -> new NoSuchElementException("用户不存在"));
        if (!encoder.matches(password == null ? "" : password, u.passwordHash())) {
            throw new IllegalArgumentException("密码不对");
        }
        return u;
    }

    public User me(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("用户不存在"));
    }
}
