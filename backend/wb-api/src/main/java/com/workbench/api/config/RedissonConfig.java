package com.workbench.api.config;

import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.redisson.config.SingleServerConfig;
import org.springframework.boot.data.redis.autoconfigure.DataRedisProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

/**
 * Redisson 手动装配（仅提供 RedissonClient 给分布式锁/限流）。
 * 刻意不用 redisson-spring-boot-starter：其 spring-data 适配层会把
 * RedisTemplate 底层连接从 Lettuce 换成 RedissonConnection，
 * 与 sa-token-redis-template 写会话不兼容（SET PX 负数）。
 */
@Configuration
public class RedissonConfig {

    @Bean(destroyMethod = "shutdown")
    public RedissonClient redissonClient(DataRedisProperties redisProperties) {
        Config config = new Config();
        String address = "redis://" + redisProperties.getHost() + ":" + redisProperties.getPort();
        SingleServerConfig single = config.useSingleServer().setAddress(address);
        if (StringUtils.hasText(redisProperties.getPassword())) {
            single.setPassword(redisProperties.getPassword());
        }
        single.setDatabase(redisProperties.getDatabase());
        return Redisson.create(config);
    }
}
