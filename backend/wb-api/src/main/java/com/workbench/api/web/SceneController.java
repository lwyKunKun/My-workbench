package com.workbench.api.web;

import com.workbench.application.scene.SceneService;
import com.workbench.domain.scene.Scene;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/scenes")
public class SceneController {

    private final SceneService scenes;

    public SceneController(SceneService scenes) {
        this.scenes = scenes;
    }

    @GetMapping
    public List<Scene> list() {
        return scenes.listScenes();
    }

    @GetMapping("/{id}")
    public Scene get(@PathVariable String id) {
        return scenes.getScene(id);
    }
}
