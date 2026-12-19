package com.workbench.domain.panel;

import java.util.List;

/** 面板仓储端口。 */
public interface PanelRepository {

    List<Panel> findByScene(String sceneId);

    long count();

    void saveAll(List<Panel> panels);
}
