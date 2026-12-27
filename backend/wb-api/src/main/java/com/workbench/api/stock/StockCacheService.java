package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Set;

/**
 * 股票数据 Redis 缓存 —— 对齐桌面端三级缓存：
 * 1. 盘中实时数据（行情/分钟资金流）：TTL 30 秒
 * 2. 日级数据（估值/概念/资金流聚合）：缓存到当日收盘后失效（15:30）
 * Redis 故障时静默降级为不缓存，不阻断取数。
 */
@Service
public class StockCacheService {

    private static final String PREFIX = "stock:";
    private static final ObjectMapper OM = SimpleHttp.OM;

    private final StringRedisTemplate redis;

    public StockCacheService(StringRedisTemplate redis) {
        this.redis = redis;
    }

    /** 读缓存（JSON 反序列化）；miss 或异常返回 null。 */
    @SuppressWarnings("unchecked")
    public <T> T get(String key, Class<T> clazz) {
        try {
            String json = redis.opsForValue().get(PREFIX + key);
            if (json == null) {
                return null;
            }
            return (T) OM.readValue(json, clazz);
        } catch (Exception e) {
            return null;
        }
    }

    /** 读缓存（JSON 反序列化）；miss 或异常返回 null。 */
    public <T> T get(String key, TypeReference<T> type) {
        try {
            String json = redis.opsForValue().get(PREFIX + key);
            if (json == null) {
                return null;
            }
            return OM.readValue(json, type);
        } catch (Exception e) {
            return null;
        }
    }

    /** 写缓存；异常静默（降级为不缓存）。 */
    public void set(String key, Object value, Duration ttl) {
        try {
            redis.opsForValue().set(PREFIX + key, OM.writeValueAsString(value), ttl);
        } catch (Exception ignored) {
            // Redis 不可用时跳过缓存
        }
    }

    /** 缓存到当日收盘后（15:30）；已过收盘则到明日 15:30。 */
    public Duration untilEod() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime eod = now.toLocalDate().atTime(15, 30);
        if (!now.isBefore(eod)) {
            eod = eod.plusDays(1);
        }
        return Duration.between(now, eod);
    }

    /** 按前缀清缓存，返回清除条数。 */
    public long clear(String prefix) {
        try {
            Set<String> keys = redis.keys(PREFIX + (prefix == null ? "" : prefix) + "*");
            if (keys == null || keys.isEmpty()) {
                return 0;
            }
            return redis.delete(keys);
        } catch (Exception e) {
            return 0;
        }
    }
}
