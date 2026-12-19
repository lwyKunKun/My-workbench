package com.workbench.domain.chat;

import java.time.Instant;

/**
 * 对话消息。role：user / assistant / system。
 * 工具调用的中间过程由模型消化，最终以 assistant 正文落库。
 */
public record ChatMessage(
        Long id,
        String sessionId,
        String role,
        String content,
        Instant createdAt
) {
    public static ChatMessage now(String sessionId, String role, String content) {
        return new ChatMessage(null, sessionId, role, content, Instant.now());
    }
}
