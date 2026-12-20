package com.workbench.domain.toolinv;

import java.time.Instant;

/** 工具调用留痕——agent 干了什么，一条一条记（阶段 A 开始启用）。 */
public record ToolInvocation(
        Long id,
        String sessionId,
        Long messageId,        // 通常为空（流式过程中落库，消息 id 事后才有）
        String toolName,
        String argsJson,
        String resultText,
        String status,         // ok / error
        long elapsedMs,
        Instant createdAt
) {
}
