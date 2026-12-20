package com.workbench.domain.chat;

import java.time.Instant;

/**
 * 对话会话 —— 一个场景可以有多个会话。
 * pinned = 该场景的「常驻会话」：面板打开永远先进钉住的会话（每场景最多一个）。
 */
public record ChatSession(
        String id,
        String sceneId,
        Long userId,
        String title,
        String status,       // active / archived
        boolean pinned,
        Instant createdAt,
        Instant updatedAt
) {
}
