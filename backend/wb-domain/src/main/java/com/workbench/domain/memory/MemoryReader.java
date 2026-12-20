package com.workbench.domain.memory;

import java.util.List;
import java.util.Optional;

/**
 * 记忆仓库读取端口 —— Markdown 记忆永远在文件系统上（ADR-000 数据分层），
 * 这里只做「安全的读」：路径越界一律拒绝。
 */
public interface MemoryReader {

    /** 读文本文件（相对 MEMORY_ROOT 的路径）。文件不存在返回 empty。 */
    Optional<String> readText(String relPath);

    /**
     * 场景记忆目录树（memory/{sceneId}/ 下，最多 depth 层）。
     * 场景目录不存在返回 empty。
     */
    Optional<FileNode> tree(String sceneId, int depth);

    /**
     * 把场景记忆目录移入回收站（可还原）——删除场景时调用。
     * 返回回收站内的新相对路径；场景目录不存在返回 empty。
     */
    Optional<String> moveToTrash(String sceneId);

    /** 文件节点（树用）。dir=true 时 children 有值；size 为文件字节数（目录 0）。 */
    record FileNode(String name, String path, boolean dir, long size, List<FileNode> children) {
    }
}
