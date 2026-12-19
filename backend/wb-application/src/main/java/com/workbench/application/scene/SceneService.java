package com.workbench.application.scene;

import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;

import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 场景用例：列出、查看。后续排序调整 / 面板布局也挂在这里。
 */
public class SceneService {

    private final SceneRepository scenes;

    public SceneService(SceneRepository scenes) {
        this.scenes = scenes;
    }

    /** 全部场景，按 sortOrder 排列。 */
    public List<Scene> listScenes() {
        return scenes.findAll().stream()
                .sorted(Comparator.comparingInt(Scene::sortOrder))
                .toList();
    }

    /** 单个场景；不存在抛 NoSuchElementException（全局 advice 转 404）。 */
    public Scene getScene(String id) {
        return scenes.findById(id)
                .orElseThrow(() -> new NoSuchElementException("场景不存在: " + id));
    }
}
