package com.workbench.api.admin;

import cn.dev33.satoken.interceptor.SaInterceptor;
import cn.dev33.satoken.stp.StpUtil;
import cn.dev33.satoken.strategy.SaJsonStrategy;
import com.workbench.common.model.LoginUser;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Sa-Token：后台接口登录校验。
 * 场景 API 仍由 Spring Security + JWT 守护；后台 /login /getInfo /getRouters 与 /api/system/** 走 Sa-Token。
 */
@Configuration
public class SaTokenConfig implements WebMvcConfigurer {

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new SaInterceptor(handle -> StpUtil.checkLogin()))
                .addPathPatterns(
                        "/getInfo",
                        "/getRouters",
                        "/logout",
                        "/system/**",
                        "/monitor/**",
                        "/life/**",
                        "/bookmark/**",
                        "/stock/**",
                        "/ai/**",
                        "/flash/**",
                        "/kb/**",
                        "/prompt/**",
                        "/dev/**",
                        "/github/**",
                        "/vault/**",
                        "/mindmap/**",
                        "/graphs/**",
                        "/graph-plan/**",
                        "/image/**",
                        "/task/**",
                        "/api/system/**",
                        "/api/monitor/**",
                        "/api/admin/**")
                .excludePathPatterns(
                        "/login",
                        "/captchaImage",
                        "/api/auth/**",
                        "/api/health",
                        "/error");
    }

    @Bean
    public InitializingBean saJsonWhitelistInitializer() {
        return () -> SaJsonStrategy.instance.registerAllowType(LoginUser.class);
    }
}
