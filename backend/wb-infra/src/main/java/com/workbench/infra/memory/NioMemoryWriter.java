package com.workbench.infra.memory;

import com.workbench.domain.memory.MemoryWriter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** 记忆仓库写入实现——只允许 MEMORY_ROOT 内（越界拒绝，SecurityException）。 */
@Component
public class NioMemoryWriter implements MemoryWriter {

    private final Path root;

    public NioMemoryWriter(@Value("${workbench.memory-root}") String memoryRoot) {
        String p = memoryRoot.startsWith("~")
                ? System.getProperty("user.home") + memoryRoot.substring(1) : memoryRoot;
        this.root = Path.of(p).normalize();
    }

    @Override
    public int writeText(String relPath, String content) {
        Path target = root.resolve(relPath).normalize();
        if (!target.startsWith(root)) {
            throw new SecurityException("路径越界（记忆仓库之外）: " + relPath);
        }
        try {
            if (target.getParent() != null) {
                Files.createDirectories(target.getParent());
            }
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            Files.write(target, bytes);
            return bytes.length;
        } catch (IOException e) {
            throw new IllegalStateException("写入失败: " + relPath + " — " + e.getMessage(), e);
        }
    }
}
