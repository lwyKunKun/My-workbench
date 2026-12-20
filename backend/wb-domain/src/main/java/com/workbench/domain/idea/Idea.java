package com.workbench.domain.idea;

import java.time.Instant;
import java.util.List;

/**
 * 想法库一行。
 * rounds：接着聊多轮 [{at, user, ai}]，详情弹层展示。
 */
public record Idea(
        Long id,
        Long userId,
        String text,
        String tags,
        String status,
        String advice,
        Instant adviceAt,
        List<IdeaRound> rounds,
        Instant createdAt,
        Instant updatedAt
) {
    public static final String ST_NEW = "新想法";
    public static final String ST_FOLLOW = "跟进中";
    public static final String ST_HANDED = "已转交";
    public static final String ST_DROP = "放弃";

    public record IdeaRound(long at, String user, String ai) {
    }

    public static Idea newIdea(Long userId, String text, String tags) {
        Instant now = Instant.now();
        return new Idea(null, userId, text, tags == null ? "" : tags, ST_NEW, "", null,
                List.of(), now, now);
    }
}
