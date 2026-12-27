package com.workbench.api.stock;

import org.springframework.stereotype.Component;

import java.util.concurrent.Callable;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 东财统一限流器 —— 从 a-stock-data-desktop em_client.py 移植。
 * 东财系接口有风控：每秒 >5 次 / 单 IP 并发 ≥10 → 临时封 IP。
 * 串行限流（最小间隔 1s + 随机抖动），多线程环境下通过内置锁保证串行。
 */
@Component
public class EmRateLimiter {

    private static final long MIN_INTERVAL_MS = 1000;

    private final Object lock = new Object();
    private long lastCallMs = 0;

    public <T> T execute(Callable<T> call) {
        synchronized (lock) {
            long now = System.currentTimeMillis();
            long wait = MIN_INTERVAL_MS - (now - lastCallMs);
            if (wait > 0) {
                try {
                    Thread.sleep(wait + ThreadLocalRandom.current().nextLong(100, 500));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            try {
                return call.call();
            } catch (RuntimeException e) {
                throw e;
            } catch (Exception e) {
                throw new RuntimeException(e.getMessage(), e);
            } finally {
                lastCallMs = System.currentTimeMillis();
            }
        }
    }
}
