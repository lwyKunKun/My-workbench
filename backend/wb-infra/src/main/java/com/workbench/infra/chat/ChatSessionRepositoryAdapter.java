package com.workbench.infra.chat;

import com.workbench.domain.chat.ChatSession;
import com.workbench.domain.chat.ChatSessionRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
public class ChatSessionRepositoryAdapter implements ChatSessionRepository {

    private final ChatSessionJpaRepository jpa;

    public ChatSessionRepositoryAdapter(ChatSessionJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<ChatSession> findById(String id) {
        return jpa.findById(id).map(ChatSessionEntity::toDomain);
    }

    @Override
    public List<ChatSession> findByScene(String sceneId, Long userId) {
        List<ChatSessionEntity> rows = (userId == null)
                ? jpa.findBySceneIdOrderByPinnedDescUpdatedAtDesc(sceneId)
                : jpa.findBySceneIdAndUserIdOrderByPinnedDescUpdatedAtDesc(sceneId, userId);
        return rows.stream().map(ChatSessionEntity::toDomain).toList();
    }

    @Override
    public ChatSession save(ChatSession session) {
        return jpa.save(ChatSessionEntity.fromDomain(session)).toDomain();
    }
}
