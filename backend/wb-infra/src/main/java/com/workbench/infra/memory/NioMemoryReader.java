package com.workbench.infra.memory;

import com.workbench.domain.memory.MemoryReader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * 记忆仓库的 NIO 实现 —— 直接挂接现有 Markdown 记忆目录（不搬迁，ADR-000）。
 *
 * 安全规则：任何路径先 resolve 进 MEMORY_ROOT 再 normalize，
 * 结果必须仍在根内，否则拒绝（防 ../ 越界）。
 */
@Component
public class NioMemoryReader implements MemoryReader {

    private final Path root;

    public NioMemoryReader(@Value("${workbench.memory-root}") String memoryRoot) {
        this.root = Path.of(expandHome(memoryRoot)).normalize();
        if (!Files.isDirectory(root)) {
            throw new IllegalStateException("记忆目录不存在: " + root);
        }
    }

    @Override
    public Optional<String> readText(String relPath) {
        Path target = resolve(relPath);
        if (target == null || !Files.isRegularFile(target)) {
            return Optional.empty();
        }
        try {
            return Optional.of(Files.readString(target));
        } catch (IOException e) {
            return Optional.empty();
        }
    }

    @Override
    public Optional<FileNode> tree(String sceneId, int depth) {
        Path dir = resolve(sceneId);
        if (dir == null || !Files.isDirectory(dir)) {
            return Optional.empty();
        }
        return Optional.of(buildTree(dir, dir, Math.min(Math.max(depth, 1), 6)));
    }

    @Override
    public Optional<String> moveToTrash(String sceneId) {
        Path src = resolve(sceneId);
        if (src == null || !Files.isDirectory(src)) {
            return Optional.empty();
        }
        try {
            Path trash = root.resolve(".trash");
            Files.createDirectories(trash);
            String stamped = sceneId + "-" + System.currentTimeMillis();
            Path target = trash.resolve(stamped);
            Files.move(src, target);
            return Optional.of(".trash/" + stamped);
        } catch (IOException e) {
            throw new IllegalStateException("移入回收站失败: " + e.getMessage(), e);
        }
    }

    /** 场景目录的物理路径（给 MemoryService 等组合用）。 */
    Path sceneDir(String sceneId) {
        Path dir = resolve(sceneId);
        return dir != null && Files.isDirectory(dir) ? dir : null;
    }

    /** 解析相对路径；越界或非法返回 null（不抛异常，调用方按「不存在」处理）。 */
    private Path resolve(String relPath) {
        if (relPath == null || relPath.isBlank()) {
            return null;
        }
        Path p = root.resolve(relPath).normalize();
        if (!p.startsWith(root)) {
            return null;
        }
        return p;
    }

    private FileNode buildTree(Path base, Path dir, int depth) {
        List<FileNode> children = new ArrayList<>();
        if (depth > 0) {
            try (var stream = Files.list(dir)) {
                stream.filter(Files::isReadable)
                        .forEach(child -> {
                            boolean isDir = Files.isDirectory(child);
                            if (isDir) {
                                // 目录递归；跳过空名/隐藏目录减少噪声
                                String name = child.getFileName().toString();
                                if (name.startsWith(".")) {
                                    return;
                                }
                                children.add(buildTree(base, child, depth - 1));
                            } else {
                                children.add(leaf(base, child));
                            }
                        });
            } catch (IOException e) {
                // 读不了的目录按空处理
            }
        }
        children.sort(Comparator.comparing(FileNode::dir).reversed()
                .thenComparing(FileNode::name));
        String rel = base.equals(dir) ? "" : base.relativize(dir).toString();
        return new FileNode(dir.getFileName().toString(), rel, true, 0, children);
    }

    private FileNode leaf(Path base, Path file) {
        String rel = base.relativize(file).toString();
        long size = 0;
        try {
            size = Files.size(file);
        } catch (IOException e) { /* 读不到按 0 */ }
        return new FileNode(file.getFileName().toString(), rel, false, size, List.of());
    }

    private static String expandHome(String p) {
        if (p.startsWith("~")) {
            return System.getProperty("user.home") + p.substring(1);
        }
        return p;
    }
}
