package com.workbench.infra.panel;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PanelJpaRepository extends JpaRepository<PanelEntity, Long> {

    List<PanelEntity> findBySceneIdOrderBySortOrder(String sceneId);
}
