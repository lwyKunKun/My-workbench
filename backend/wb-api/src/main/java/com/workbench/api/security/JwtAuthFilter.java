package com.workbench.api.security;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * 从 Authorization: Bearer 解 JWT → 构造 Caller 放进 SecurityContext。
 * 无 token / token 无效 → 匿名（由 SecurityConfig 的授权规则拦 401/403）。
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    public static final String ATTR_CALLER = "wb.caller";

    private final JwtService jwt;

    public JwtAuthFilter(JwtService jwt) {
        this.jwt = jwt;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            try {
                Claims claims = jwt.parse(header.substring(7));
                Caller caller = new Caller(
                        claims.get("uid", Long.class),
                        claims.getSubject(),
                        claims.get("role", String.class));
                request.setAttribute(ATTR_CALLER, caller);
                Authentication auth = new UsernamePasswordAuthenticationToken(
                        caller, null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + caller.role().toUpperCase())));
                SecurityContextHolder.getContext().setAuthentication(auth);
            } catch (Exception e) {
                // 无效 token 按匿名处理
            }
        }
        chain.doFilter(request, response);
    }

    /** Controller 里取当前调用者的统一入口。 */
    public static Caller callerOf(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof Caller c) {
            return c;
        }
        throw new IllegalStateException("未认证");
    }
}
