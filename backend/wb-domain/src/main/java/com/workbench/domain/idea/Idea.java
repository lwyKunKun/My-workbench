package com.workbench.domain.idea;

import java.time.Instant;

/** 想法 —— 先存下来，长出眉目再转给对口场景。userId = 归属。 */
public record Idea(
        Long id,
        Long userId,
        String text,
        String tags,          // 顿号/逗号分隔的标签串（旧系统同风格）
        String status,        // open / done / dropped
        Instant createdAt,
        Instant updatedAt
) {
    public static Idea newIdea(Long userId, String text, String tags) {
        return new Idea(null, userId, text, tags == null ? "" : tags, "open", Instant.now(), Instant.now());
    }
}
