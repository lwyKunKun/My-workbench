package com.workbench.api.admin;

import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.data.redis.connection.DataType;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Redis 缓存监控。 */
@RestController
@RequestMapping("/monitor/cache")
public class MonitorCacheController {
    private final StringRedisTemplate redis;

    public MonitorCacheController(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @GetMapping
    public R<Map<String, Object>> info() {
        SecurityUtils.getLoginUser();
        Map<String, Object> data = new LinkedHashMap<>();
        Properties info = redis.execute((RedisCallback<Properties>) c -> c.serverCommands().info());
        Long dbSize = redis.execute((RedisCallback<Long>) c -> c.serverCommands().dbSize());
        data.put("info", info == null ? Map.of() : toMap(info));
        data.put("dbSize", dbSize == null ? 0 : dbSize);
        return R.ok(data);
    }

    @GetMapping({"/getNames", "/names"})
    public R<Map<String, String>> names() {
        SecurityUtils.getLoginUser();
        return R.ok(namePrefixes());
    }

    private Map<String, String> namePrefixes() {
        Map<String, String> names = new LinkedHashMap<>();
        names.put("登录令牌", "Authorization:login:token:");
        names.put("用户会话", "Authorization:login:session:");
        names.put("Sa-Token令牌", "satoken:login:token:");
        names.put("验证码", "captcha:");
        return names;
    }

    @GetMapping("/getKeys/{cacheName}")
    public R<List<String>> keys(@PathVariable String cacheName) {
        SecurityUtils.getLoginUser();
        String prefix = namePrefixes().get(cacheName);
        if (prefix == null) prefix = cacheName;
        String pattern = (prefix == null || prefix.isBlank()) ? "*" : prefix + "*";
        List<String> keys = new ArrayList<>();
        try (var cursor = redis.scan(ScanOptions.scanOptions().match(pattern).count(200).build())) {
            while (cursor.hasNext() && keys.size() < 500) {
                keys.add(cursor.next());
            }
        }
        return R.ok(keys);
    }

    @GetMapping("/getValue")
    public R<Object> value(@RequestParam String key) {
        SecurityUtils.getLoginUser();
        if (key == null || key.isBlank()) throw new ServiceException("key 必填");
        DataType type = redis.type(key);
        if (type == null || type == DataType.NONE) return R.fail("键不存在或已过期");
        return switch (type) {
            case STRING -> R.ok(redis.opsForValue().get(key));
            case HASH -> R.ok(redis.opsForHash().entries(key));
            case LIST -> R.ok(redis.opsForList().range(key, 0, 200));
            case SET -> R.ok(redis.opsForSet().members(key));
            case ZSET -> R.ok(redis.opsForZSet().rangeWithScores(key, 0, 200));
            default -> R.fail("暂不支持类型: " + type);
        };
    }

    @DeleteMapping("/clear")
    public R<Void> clear(@RequestParam String key) {
        SecurityUtils.getLoginUser();
        if (key == null || key.isBlank()) throw new ServiceException("key 必填");
        redis.delete(key);
        return R.ok();
    }

    private static Map<String, String> toMap(Properties p) {
        Map<String, String> m = new LinkedHashMap<>();
        for (String name : p.stringPropertyNames()) m.put(name, p.getProperty(name));
        return m;
    }

}

