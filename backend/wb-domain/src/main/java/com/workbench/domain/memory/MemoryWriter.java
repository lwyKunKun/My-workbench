package com.workbench.domain.memory;

/**
 * 记忆仓库写入端口 —— 与 MemoryReader 同一套安全规则：
 * 只允许 MEMORY_ROOT 内；具体「谁允许写」由 AuthorityService 判定后调用。
 */
public interface MemoryWriter {

    /** 写文本文件（相对 MEMORY_ROOT）；父目录不存在则创建。返回写入字节数。 */
    int writeText(String relPath, String content);
}
