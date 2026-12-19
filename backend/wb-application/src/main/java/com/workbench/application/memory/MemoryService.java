package com.workbench.application.memory;

import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.memory.MemoryReader.FileNode;

import java.util.Optional;

/**
 * 记忆读取用例 —— 只读（写通道阶段 3 经权限门另开）。
 * 路径安全由 MemoryReader 实现层保证（越界一律不存在）。
 */
public class MemoryService {

    public static final String IDENTITY_FILE = "身份卡.md";
    public static final String PROJECT_FILE = "项目信息.md";
    public static final String INDEX_FILE = "_文件索引.md";

    private final MemoryReader memory;

    public MemoryService(MemoryReader memory) {
        this.memory = memory;
    }

    /** 场景身份卡。 */
    public Optional<String> identity(String sceneId) {
        return memory.readText(sceneId + "/" + IDENTITY_FILE);
    }

    /** 场景项目信息（§〇 开场交接所在）。 */
    public Optional<String> projectInfo(String sceneId) {
        return memory.readText(sceneId + "/" + PROJECT_FILE);
    }

    /** 场景文件索引。 */
    public Optional<String> indexMap(String sceneId) {
        return memory.readText(sceneId + "/" + INDEX_FILE);
    }

    /** 场景记忆目录下任一文件（相对 scene 目录的路径）。 */
    public Optional<String> sceneFile(String sceneId, String relPath) {
        return memory.readText(sceneId + "/" + relPath);
    }

    /** 直接按相对 MEMORY_ROOT 的路径读（通用文件浏览）。 */
    public Optional<String> readRel(String relPath) {
        return memory.readText(relPath);
    }

    /** 场景记忆目录树。 */
    public Optional<FileNode> tree(String sceneId, int depth) {
        return memory.tree(sceneId, depth);
    }
}
