package com.workbench.domain.dispatch;

import java.time.Instant;

/**
 * 派单 —— 跨场景协作的最小单据（对齐旧 dispatch-ledger.jsonl 语义）。
 * 回执并入主表（结论 + 落盘路径 + 时间）。
 */
public record DispatchOrder(
        String hash,          // 8 位短哈希（旧系统同款标识）
        String topic,
        String fromScene,
        String toScene,
        String kind,          // 派单 / 请求 / 提醒
        String body,
        String status,        // open / acked / closed
        String ackConclusion,
        String ackPath,
        Instant ackedAt,
        Instant createdAt
) {
}
