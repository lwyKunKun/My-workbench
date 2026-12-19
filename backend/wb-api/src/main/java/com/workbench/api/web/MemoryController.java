package com.workbench.api.web;

import com.workbench.application.memory.MemoryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.NoSuchElementException;

/**
 * 记忆/文件只读接口（阶段 1）。
 * 面板默认文件走便捷端点；通用浏览走 fs 端点。
 */
@RestController
public class MemoryController {

    private final MemoryService memory;

    public MemoryController(MemoryService memory) {
        this.memory = memory;
    }

    /** 场景记忆目录树。 */
    @GetMapping("/api/fs/tree")
    public Map<String, Object> tree(@RequestParam String scene,
                                    @RequestParam(defaultValue = "4") int depth) {
        return memory.tree(scene, depth)
                .map(node -> Map.<String, Object>of("scene", scene, "root", node))
                .orElseThrow(() -> new NoSuchElementException("场景记忆目录不存在: " + scene));
    }

    /** 读记忆文件（相对 MEMORY_ROOT，如 invest/项目信息.md）。 */
    @GetMapping("/api/fs/read")
    public Map<String, Object> read(@RequestParam String path) {
        String content = memory.readRel(path)
                .orElseThrow(() -> new NoSuchElementException("文件不存在: " + path));
        return Map.of("path", path, "content", content);
    }

    /** 场景目录下的相对文件（前端文件树点击用）。 */
    @GetMapping("/api/memory/{scene}/file")
    public Map<String, Object> sceneFile(@PathVariable String scene,
                                         @RequestParam String name) {
        String content = memory.sceneFile(scene, name)
                .orElseThrow(() -> new NoSuchElementException("文件不存在: " + scene + "/" + name));
        return Map.of("scene", scene, "name", name, "content", content);
    }
}
