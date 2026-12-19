package com.workbench.infra.panel;

import com.workbench.domain.panel.Panel;
import com.workbench.domain.panel.PanelRepository;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class PanelRepositoryAdapter implements PanelRepository {

    private final PanelJpaRepository jpa;

    public PanelRepositoryAdapter(PanelJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public List<Panel> findByScene(String sceneId) {
        return jpa.findBySceneIdOrderBySortOrder(sceneId).stream().map(PanelEntity::toDomain).toList();
    }

    @Override
    public long count() {
        return jpa.count();
    }

    @Override
    public void saveAll(List<Panel> panels) {
        jpa.saveAll(panels.stream().map(PanelEntity::fromDomain).toList());
    }
}
