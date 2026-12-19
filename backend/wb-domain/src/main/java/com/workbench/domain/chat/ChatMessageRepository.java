package com.workbench.domain.chat;

import java.util.List;

public interface ChatMessageRepository {

    ChatMessage append(ChatMessage message);

    /** 会话消息，按时间正序（历史重放用）。 */
    List<ChatMessage> findBySession(String sessionId);
}
