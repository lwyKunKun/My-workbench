package com.workbench.application.scene;

import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.panel.Panel;
import com.workbench.domain.panel.PanelRepository;
import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 场景用例：列出、查看。后续排序调整 / 面板布局也挂在这里。
 */
public class SceneService {

    private final SceneRepository scenes;
    private final MemoryReader memory;
    private final PanelRepository panels;
    // JavaTimeModule：meta 快照里的 createdAt/updatedAt 是 Instant，需要 jsr310 支持
    private final ObjectMapper mapper = new ObjectMapper()
            .registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());

    public SceneService(SceneRepository scenes, MemoryReader memory, PanelRepository panels) {
        this.scenes = scenes;
        this.memory = memory;
        this.panels = panels;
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
                s.projectRoot(), s.createdAt(), java.time.Instant.now()));
    }

    /**
     * 删除场景：记忆目录移入回收站（可还原）→ 删 scenes 行（panels 级联删除）。
     * 删除前把 scenes 行 + 全部面板快照存为回收站内的 .meta.json，还原时重建。
     * act_logs / chat_sessions / ideas 等历史数据保留。
     */
    public String deleteScene(String id) {
        Scene s = getScene(id);
        List<Panel> scenePanels = panels.findByScene(id);
        String trashName = memory.moveToTrash(id, metaJson(s, scenePanels))
                .orElseThrow(() -> new NoSuchElementException("场景记忆目录不存在: " + id));
        scenes.delete(id);
        return "场景「" + s.name() + "」已删除。记忆已移到回收站：" + trashName
                + "（设置页的回收站里可以一键还原）";
    }

    /** 从回收站还原场景：目录移回 + 按 .meta.json 重建 scenes 行与面板。 */
    public String restore(String trashName) {
        String meta = memory.restoreFromTrash(trashName);
        if (meta == null || meta.isBlank()) {
            return "✓ 目录已还原（没有元数据快照，场景行与面板需要手动补）";
        }
        try {
            var root = mapper.readTree(meta);
            var sc = root.path("scene");
            Scene scene = mapper.readValue(sc.toString(), Scene.class);
            scenes.save(scene);
            List<Panel> restored = new ArrayList<>();
            for (var p : root.path("panels")) {
                restored.add(new Panel(null,
                        scene.id(),
                        p.path("panelKey").asText(""),
                        p.path("title").asText(""),
                        p.path("sub").asText(""),
                        p.path("type").asText(""),
                        p.hasNonNull("col") ? p.get("col").asInt() : null,
                        p.hasNonNull("row") ? p.get("row").asInt() : null,
                        p.hasNonNull("w") ? p.get("w").asInt() : null,
                        p.hasNonNull("h") ? p.get("h").asInt() : null,
                        p.path("configJson").isMissingNode() ? "{}" : p.get("configJson").toString(),
                        p.path("sortOrder").asInt(0)));
            }
            if (!restored.isEmpty()) {
                panels.saveAll(restored);
            }
            return "✓ 场景「" + scene.name() + "」已还原（含 " + restored.size() + " 块面板）";
        } catch (Exception e) {
            // 补偿：DB 重建失败时把目录移回回收站，保持条目可重试（文件系统已动、DB 未动 = 半还原）
            try {
                memory.moveToTrashFromFailedRestore(trashName);
            } catch (Exception ignore) { /* 补偿失败则保留现场 */ }
            throw new IllegalStateException("还原失败（目录已放回回收站，可重试）: " + e.getMessage(), e);
        }
    }

    /** 删除时的元数据快照：scenes 行 + 全部面板。 */
    private String metaJson(Scene s, List<Panel> scenePanels) {
        try {
            var root = mapper.createObjectNode();
            var sc = mapper.createObjectNode();
            sc.put("id", s.id());
            sc.put("name", s.name());
            sc.put("icon", s.icon());
            sc.put("category", s.category());
            sc.put("duty", s.duty());
            sc.put("description", s.description());
            sc.put("cols", s.cols());
            sc.put("sortOrder", s.sortOrder());
            sc.putPOJO("skills", s.skills());
            sc.put("createdAt", s.createdAt().toString());
            sc.put("updatedAt", s.updatedAt().toString());
            root.set("scene", sc);
            var arr = mapper.createArrayNode();
            for (Panel p : scenePanels) {
                var o = arr.addObject();
                o.put("panelKey", p.panelKey());
                o.put("title", p.title());
                o.put("sub", p.sub());
                o.put("type", p.type());
                if (p.col() != null) o.put("col", p.col());
                if (p.row() != null) o.put("row", p.row());
                if (p.w() != null) o.put("w", p.w());
                if (p.h() != null) o.put("h", p.h());
                o.put("configJson", p.configJson() == null ? "{}" : p.configJson());
                o.put("sortOrder", p.sortOrder());
            }
            root.set("panels", arr);
            return mapper.writeValueAsString(root);
        } catch (Exception e) {
            return "{}";
        }
    }
}
