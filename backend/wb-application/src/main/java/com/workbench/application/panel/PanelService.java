package com.workbench.application.panel;

import com.workbench.domain.panel.Panel;
import com.workbench.domain.panel.PanelRepository;

import java.util.List;

/** 面板用例：按场景列出面板（网格布局数据）。 */
public class PanelService {

    private final PanelRepository panels;

    public PanelService(PanelRepository panels) {
        this.panels = panels;
    }

    public List<Panel> panelsOf(String sceneId) {
        return panels.findByScene(sceneId);
    }
}
