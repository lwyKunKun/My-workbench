package com.workbench.domain.actlog;

import java.time.Instant;

/**
 * 操作留痕 —— 旧系统 data/acts/*.jsonl 的库化。
 * userId = 操作人归属（null = 历史导入数据 / 系统）。
 */
public record ActLog(
        Long id,
        Instant ts,
        String sceneId,
        Long userId,
        String actor,        // user / system / ai:<角色>
        String action,       // 进入场景 / 记想法 / 派单 ...
        String target,
        String detail,
        String result
) {
    public static ActLog of(String sceneId, Long userId, String actor, String action, String target) {
        return new ActLog(null, Instant.now(), sceneId, userId, actor, action, target, "", "ok");
    }
}
