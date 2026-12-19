package com.workbench.infra.chat;

import com.workbench.domain.chat.ChatMessage;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "chat_messages")
public class ChatMessageEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String sessionId;
    public String role;
    public String content;
    public Instant createdAt;

    protected ChatMessageEntity() { /* JPA 需要 */ }

    static ChatMessageEntity fromDomain(ChatMessage m) {
        ChatMessageEntity e = new ChatMessageEntity();
        e.sessionId = m.sessionId();
        e.role = m.role();
        e.content = m.content();
        e.createdAt = m.createdAt() == null ? Instant.now() : m.createdAt();
        return e;
    }

    ChatMessage toDomain() {
        return new ChatMessage(id, sessionId, role, content, createdAt);
    }
}
