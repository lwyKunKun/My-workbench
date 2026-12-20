package com.workbench.application.scene;

import com.workbench.domain.memory.MemoryReader;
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
    private final MemoryReader memory;

    public SceneService(SceneRepository scenes, MemoryReader memory) {
        this.scenes = scenes;
        this.memory = memory;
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

    /** 场景重命名：只改显示名（id / 记忆目录 / 面板配置不动）。 */
    public Scene rename(String id, String name) {
        Scene s = getScene(id);
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("场景名必填");
        }
        return scenes.save(new Scene(s.id(), name.trim(), s.icon(), s.category(),
                s.duty(), s.description(), s.cols(), s.sortOrder(), s.skills(),
                s.createdAt(), java.time.Instant.now()));
    }

    /**
     * 删除场景：记忆目录移入回收站（可还原）→ 删 scenes 行（panels 级联删除）。
     * act_logs / chat_sessions / ideas 等历史数据保留。
     */
    public String deleteScene(String id) {
        Scene s = getScene(id);
        String trashPath = memory.moveToTrash(id)
                .orElseThrow(() -> new NoSuchElementException("场景记忆目录不存在: " + id));
        scenes.delete(id);
        return "场景「" + s.name() + "」已删除。记忆已移到回收站：" + trashPath
                + "（需要时可以从那里还原）";
    }
}
