package com.workbench.domain.idea;

import java.time.Instant;

/**
 * 想法库一行。
 * status：新想法 / 跟进中 / 已转交 / 放弃（对齐旧系统中文状态）。
 * advice：AI 建议（可手填或场景 AI 回写）。
 */
public record Idea(
        Long id,
        Long userId,
        String text,
        String tags,
        String status,
        String advice,
        Instant adviceAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static final String ST_NEW = "新想法";
    public static final String ST_FOLLOW = "跟进中";
    public static final String ST_HANDED = "已转交";
    public static final String ST_DROP = "放弃";

    public static Idea newIdea(Long userId, String text, String tags) {
        Instant now = Instant.now();
        return new Idea(null, userId, text, tags == null ? "" : tags, ST_NEW, "", null, now, now);
    }
}
