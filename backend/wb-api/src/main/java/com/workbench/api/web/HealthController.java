package com.workbench.api.web;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {

    private final JdbcTemplate jdbc;

    public HealthController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 健康检查：顺带验证 PG 连通，前端用它做启动探测。 */
    @GetMapping("/health")
    public Map<String, Object> health() {
        String dbVersion = jdbc.queryForObject("select version()", String.class);
        return Map.of(
                "status", "ok",
                "service", "workbench-api",
                "db", dbVersion != null && dbVersion.contains("PostgreSQL") ? "connected" : "unknown",
                "time", Instant.now().toString()
        );
    }
}
