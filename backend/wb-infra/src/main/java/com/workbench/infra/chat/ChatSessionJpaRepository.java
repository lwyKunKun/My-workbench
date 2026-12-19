package com.workbench.infra.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatSessionJpaRepository extends JpaRepository<ChatSessionEntity, String> {

    List<ChatSessionEntity> findBySceneIdOrderByUpdatedAtDesc(String sceneId);

    List<ChatSessionEntity> findBySceneIdAndUserIdOrderByUpdatedAtDesc(String sceneId, Long userId);
}
