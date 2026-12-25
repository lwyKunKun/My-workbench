package com.workbench.api.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * 无状态 JWT 安全配置（Spring Security 7）：
 * 放行：静态资源（SPA）与 /api/auth/**；拦截其余 /api/**；
 * 仪表盘/周报/设置/写痕/权限审批 = 管理员专属。
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtService jwt) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                // 关闭 Spring Security 默认 /logout（否则 302 抢在控制器前，Sa-Token 会话无法注销）
                .logout(logout -> logout.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new JwtAuthFilter(jwt), UsernamePasswordAuthenticationFilter.class)
                .authorizeHttpRequests(auth -> auth
                        // SPA 与静态资源：未登录也能拿到登录页
                        .requestMatchers("/", "/index.html", "/assets/**", "/icon.svg",
                                "/manifest.webmanifest", "/*.js", "/*.css").permitAll()
                        // 认证入口
                        .requestMatchers("/api/auth/**").permitAll()
                        // 后台 Sa-Token 登录与动态路由（由 SaInterceptor 守护业务接口）
                        .requestMatchers("/login", "/logout", "/getInfo", "/getRouters", "/captchaImage").permitAll()
                        .requestMatchers("/system/**", "/monitor/**", "/api/system/**", "/api/monitor/**", "/api/admin/**").permitAll()
                        // 健康检查（启动探测）
                        .requestMatchers("/api/health").permitAll()
                        // 管理员专属
                        .requestMatchers("/api/dashboard", "/api/settings", "/api/writes",
                                "/api/review/**", "/api/scorecards/**").hasRole("ADMIN")
                        // 其余 API 一律登录
                        .requestMatchers("/api/**").authenticated()
                        // 其余路径（SPA 前端路由）放行
                        .anyRequest().permitAll())
                .exceptionHandling(e -> e.authenticationEntryPoint((req, res, ex) -> {
                    res.setStatus(401);
                    res.setContentType("application/json;charset=UTF-8");
                    res.getWriter().write("{\"error\":\"请先登录\"}");
                }));
        return http.build();
    }
}
