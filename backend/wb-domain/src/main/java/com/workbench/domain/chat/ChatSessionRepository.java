package com.workbench.domain.chat;

import java.util.List;
import java.util.Optional;

public interface ChatSessionRepository {

    Optional<ChatSession> findById(String id);

    /**
     * 场景下的会话（更新时间倒序）。
     * userId 非 null：只看该用户自己的；null：全部（admin / 历史数据）。
     */
    List<ChatSession> findByScene(String sceneId, Long userId);

    ChatSession save(ChatSession session);
}
