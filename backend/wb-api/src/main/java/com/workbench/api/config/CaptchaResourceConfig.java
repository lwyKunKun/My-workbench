package com.workbench.api.config;

import cloud.tianai.captcha.application.ImageCaptchaApplication;
import cloud.tianai.captcha.cache.CacheStore;
import cloud.tianai.captcha.common.constant.CaptchaTypeConstant;
import cloud.tianai.captcha.resource.ResourceStore;
import cloud.tianai.captcha.resource.common.model.dto.Resource;
import cloud.tianai.captcha.spring.store.impl.RedisCacheStore;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;

/**
 * 验证码配置（对齐 personal-work CaptchaResourceConfig）。
 * 1. 显式注册 RedisCacheStore：starter 自动装配的 @AutoConfigureAfter(RedisAutoConfiguration)
 *    在 Boot 4 下因类迁移失效，导致其条件装配顺序错乱而回退到内存缓存，故在此显式注册。
 * 2. 注册文字点选资源：核心库内置默认资源仅含滑块/旋转模板，文字点选（WORD_IMAGE_CLICK）需要：
 *    - 该类型的背景图资源（tag 为 null 的默认分组）
 *    - tag 为 "default" 的字体资源（生成器按 randomGetResource("font", "default") 取用）
 */
@Configuration
public class CaptchaResourceConfig {

    /** 字体资源的固定分组（与核心库取用逻辑一致） */
    private static final String FONT_TAG = "default";

    /** 验证码缓存走 Redis（持久化 + 多实例共享） */
    @Bean
    public CacheStore captchaCacheStore(StringRedisTemplate stringRedisTemplate) {
        return new RedisCacheStore(stringRedisTemplate);
    }

    @Bean
    public InitializingBean captchaResourceInitializer(ImageCaptchaApplication imageCaptchaApplication) {
        return () -> {
            ResourceStore store = imageCaptchaApplication.getImageCaptchaResourceManager().getResourceStore();
            // 文字点选背景图
            store.addResource(CaptchaTypeConstant.WORD_IMAGE_CLICK, new Resource("classpath", "captcha/bg/1.jpg"));
            // 点选文字字体
            store.addResource("font", new Resource("classpath", "captcha/font/simhei.ttf", FONT_TAG));
        };
    }
}
