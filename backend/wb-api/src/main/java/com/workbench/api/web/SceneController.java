package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.scene.SceneService;
import com.workbench.domain.scene.Scene;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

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

    /** 场景重命名（只改显示名，记忆目录不动）。仅管理员。 */
    @PostMapping("/{id}/rename")
    public Scene rename(@PathVariable String id, @RequestBody Map<String, String> body,
                        Authentication auth) {
        requireAdmin(auth);
        return scenes.rename(id, body.get("name"));
    }

    /** 删除场景：记忆移回收站（可还原）、面板级联删除、历史留痕保留。仅管理员。 */
    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable String id, Authentication auth) {
        requireAdmin(auth);
        return Map.of("result", scenes.deleteScene(id));
    }

    private static void requireAdmin(Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("仅管理员可操作");
        }
    }
}
