package com.workbench.api.admin;

import com.workbench.common.core.R;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.util.*;

/** 数据库监控：Hikari 池 + PG 信息。 */
@RestController
@RequestMapping("/monitor/db")
public class MonitorDbController {
    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    public MonitorDbController(DataSource dataSource, JdbcTemplate jdbc) {
        this.dataSource = dataSource;
        this.jdbc = jdbc;
    }

    @GetMapping
    public R<Map<String, Object>> info() {
        SecurityUtils.getLoginUser();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("pool", pool());
        data.put("server", server());
        data.put("activity", activity());
        return R.ok(data);
    }

    private Map<String, Object> pool() {
        Map<String, Object> pool = new LinkedHashMap<>();
        if (!(dataSource instanceof HikariDataSource hikari)) {
            pool.put("note", "当前数据源不是 HikariCP");
            return pool;
        }
        pool.put("poolName", hikari.getPoolName());
        pool.put("jdbcUrl", mask(hikari.getJdbcUrl()));
        pool.put("maximumPoolSize", hikari.getMaximumPoolSize());
        pool.put("minimumIdle", hikari.getMinimumIdle());
        pool.put("connectionTimeoutMs", hikari.getConnectionTimeout());
        pool.put("idleTimeoutMs", hikari.getIdleTimeout());
        HikariPoolMXBean mx = hikari.getHikariPoolMXBean();
        if (mx != null) {
            pool.put("activeConnections", mx.getActiveConnections());
            pool.put("idleConnections", mx.getIdleConnections());
            pool.put("totalConnections", mx.getTotalConnections());
            pool.put("threadsAwaitingConnection", mx.getThreadsAwaitingConnection());
        }
        return pool;
    }

    private Map<String, Object> server() {
        Map<String, Object> s = new LinkedHashMap<>();
        try {
            s.put("version", jdbc.queryForObject("SELECT version()", String.class));
            s.put("database", jdbc.queryForObject("SELECT current_database()", String.class));
            Long size = jdbc.queryForObject("SELECT pg_database_size(current_database())", Long.class);
            s.put("sizeBytes", size);
            s.put("databaseSizeBytes", size);
            s.put("sizePretty", jdbc.queryForObject("SELECT pg_size_pretty(pg_database_size(current_database()))", String.class));
            // 只统计当前数据库的会话连接数：SQLPub 为共享实例，不过滤 datname 会混入其他租户的连接导致数字失真
            s.put("connections", jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()", Long.class));
            // 整个 SQLPub 共享实例的客户端连接占用与上限（含其他租户），单独标注：
            // 非超级用户查 pg_stat_activity 时其他会话 backend_type 被置为 NULL，而 datname 可见，
            // 故以 datname IS NOT NULL 过滤掉无库后台进程，近似 max_connections 客户端连接口径
            s.put("instanceConnections", jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname IS NOT NULL", Long.class));
            s.put("maxConnections", jdbc.queryForObject("SELECT current_setting('max_connections')::int", Integer.class));
        } catch (Exception e) {
            s.put("error", e.getMessage());
        }
        return s;
    }

    private List<Map<String, Object>> activity() {
        try {
            return jdbc.query("""
                SELECT COALESCE(state, 'unknown') AS state, COUNT(*) AS cnt
                FROM pg_stat_activity
                WHERE datname = current_database()
                GROUP BY state
                ORDER BY cnt DESC
                """, (rs, i) -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("state", rs.getString("state"));
                m.put("count", rs.getLong("cnt"));
                return m;
            });
        } catch (Exception e) {
            return List.of(Map.of("error", e.getMessage()));
        }
    }

    private static String mask(String url) {
        if (url == null) return "";
        return url.replaceAll("password=[^&]*", "password=***");
    }
}
