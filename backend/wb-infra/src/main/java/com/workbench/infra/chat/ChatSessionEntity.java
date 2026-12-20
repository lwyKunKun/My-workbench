package com.workbench.infra.chat;

import com.workbench.domain.chat.ChatSession;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "chat_sessions")
public class ChatSessionEntity {

    @Id
    public String id;
    public String sceneId;
    public Long userId;
    public String title;
    public String status;
    public boolean pinned;
    public Instant createdAt;
    public Instant updatedAt;

    protected ChatSessionEntity() { /* JPA 需要 */ }

    static ChatSessionEntity fromDomain(ChatSession s) {
        ChatSessionEntity e = new ChatSessionEntity();
        e.id = s.id();
        e.sceneId = s.sceneId();
        e.userId = s.userId();
        e.title = s.title();
        e.status = s.status();
        e.pinned = s.pinned();
        e.createdAt = s.createdAt() == null ? Instant.now() : s.createdAt();
        e.updatedAt = Instant.now();
        return e;
    }

    ChatSession toDomain() {
        return new ChatSession(id, sceneId, userId, title, status, pinned, createdAt, updatedAt);
    }
}
