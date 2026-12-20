package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.scene.SceneService;
import com.workbench.domain.memory.MemoryReader;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** 回收站（已删场景）：列表 + 一键还原。仅管理员。 */
@RestController
public class TrashController {

    private final MemoryReader memory;
    private final SceneService scenes;

    public TrashController(MemoryReader memory, SceneService scenes) {
        this.memory = memory;
        this.scenes = scenes;
    }

    /** 回收站条目（含删除时间与快照元数据）。 */
    @GetMapping("/api/trash")
    public List<Map<String, Object>> list(Authentication auth) {
        requireAdmin(auth);
        List<Map<String, Object>> out = new ArrayList<>();
        for (MemoryReader.TrashItem t : memory.listTrash()) {
            out.add(Map.of(
                    "trashName", t.trashName(),
                    "sceneId", t.sceneId(),
                    "deletedAt", t.deletedAt()));
        }
        return out;
    }

    /** 一键还原：目录移回 + 按 .meta.json 重建场景行与面板。 */
    @PostMapping("/api/trash/{name}/restore")
    public Map<String, Object> restore(@PathVariable String name, Authentication auth) {
        requireAdmin(auth);
        return Map.of("result", scenes.restore(name));
    }

    private static void requireAdmin(Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("仅管理员可操作");
        }
    }
}
