package com.workbench.api.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/** JWT 签发与校验（HS256）。secret 从配置读，缺省为开发值——公网部署必须换。 */
@Component
public class JwtService {

    private final SecretKey key;
    private final long ttlMs;

    public JwtService(@Value("${workbench.jwt.secret:wb-dev-secret-change-me-in-production-0123456789}") String secret,
                      @Value("${workbench.jwt.ttl-hours:168}") long ttlHours) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.ttlMs = ttlHours * 3600_000L;
    }

    /** subject = username；claims：uid / role。 */
    public String issue(Long userId, String username, String role) {
        Date now = new Date();
        return Jwts.builder()
                .subject(username)
                .claim("uid", userId)
                .claim("role", role)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + ttlMs))
                .signWith(key)
                .compact();
    }

    /** 校验失败抛 JwtException/IllegalArgumentException；通过则返回 claims。 */
    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
    }
}
