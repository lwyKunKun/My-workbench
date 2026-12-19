package com.workbench.domain.chat;

import java.time.Instant;

/**
 * 对话会话 —— 一个场景可以有多个会话（对齐旧系统「面板钉会话」的心智）。
 * userId = 会话归属：user 只看自己的，admin 看全部（含 null 归属的历史数据）。
 */
public record ChatSession(
        String id,
        String sceneId,
        Long userId,
        String title,
        String status,       // active / archived
        Instant createdAt,
        Instant updatedAt
) {
}
