package com.workbench.domain.score;

import java.time.Instant;

/**
 * 评分卡（偏好标准场景）—— hard/red/bonus 原样 jsonb 存储（对齐旧评分卡.json 结构）。
 * hard: {"H1":"pass","H2":"fail","H3":"unknown",...}；red: 红线命中数组；bonus: {"S1":{"score":n,"note":...}}
 */
public record Scorecard(
        Long id,
        String name,
        String hardJson,
        String redJson,
        String bonusJson,
        Instant createdAt,
        Instant updatedAt
) {
}
