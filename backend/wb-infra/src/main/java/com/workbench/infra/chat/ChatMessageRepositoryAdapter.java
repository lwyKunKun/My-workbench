package com.workbench.infra.chat;

import com.workbench.domain.chat.ChatMessage;
import com.workbench.domain.chat.ChatMessageRepository;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class ChatMessageRepositoryAdapter implements ChatMessageRepository {

    private final ChatMessageJpaRepository jpa;

    public ChatMessageRepositoryAdapter(ChatMessageJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public ChatMessage append(ChatMessage message) {
        return jpa.save(ChatMessageEntity.fromDomain(message)).toDomain();
    }

    @Override
    public List<ChatMessage> findBySession(String sessionId) {
        return jpa.findBySessionIdOrderByIdAsc(sessionId).stream()
                .map(ChatMessageEntity::toDomain).toList();
    }
}
