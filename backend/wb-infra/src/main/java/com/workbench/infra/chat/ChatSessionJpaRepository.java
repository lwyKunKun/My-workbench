package com.workbench.infra.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatSessionJpaRepository extends JpaRepository<ChatSessionEntity, String> {

    List<ChatSessionEntity> findBySceneIdOrderByPinnedDescUpdatedAtDesc(String sceneId);

    List<ChatSessionEntity> findBySceneIdAndUserIdOrderByPinnedDescUpdatedAtDesc(String sceneId, Long userId);
}
