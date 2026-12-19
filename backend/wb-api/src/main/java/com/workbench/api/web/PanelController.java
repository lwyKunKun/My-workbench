package com.workbench.api.web;

import com.workbench.application.panel.PanelService;
import com.workbench.domain.panel.Panel;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class PanelController {

    private final PanelService panels;

    public PanelController(PanelService panels) {
        this.panels = panels;
    }

    /** 场景的面板布局（网格驱动数据）。 */
    @GetMapping("/api/scenes/{id}/panels")
    public List<Panel> panels(@PathVariable String id) {
        return panels.panelsOf(id);
    }
}
