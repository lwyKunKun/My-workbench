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
     * metaJson 是场景元数据快照（scenes 行 + panels），存为回收站内的 .meta.json，
     * 还原时用它重建数据库行。返回回收站内的条目名（如 wuyefei-1797...）。
     */
    Optional<String> moveToTrash(String sceneId, String metaJson);

    /** 回收站条目。 */
    record TrashItem(String trashName, String sceneId, long deletedAt) {
    }

    /** 列出回收站条目（按删除时间倒序）。 */
    List<TrashItem> listTrash();

    /** 补偿：还原的 DB 重建失败时，把目录从 memory/{sceneId} 移回回收站原位（保持可重试）。 */
    void moveToTrashFromFailedRestore(String trashName);

    /**
     * 从回收站还原：目录移回 memory/{sceneId}/，移除 .meta.json 并返回其内容
     * （供上层重建 scenes/panels 行）。目标已存在时抛异常。
     */
    String restoreFromTrash(String trashName);

    /** 文件节点（树用）。dir=true 时 children 有值；size 为文件字节数（目录 0）。 */
    record FileNode(String name, String path, boolean dir, long size, List<FileNode> children) {
    }
}
