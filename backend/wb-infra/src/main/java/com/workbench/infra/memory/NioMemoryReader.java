package com.workbench.infra.memory;

import com.workbench.domain.memory.MemoryReader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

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

    private Path trashDir() {
        return root.resolve(".trash");
    }

    @Override
    public Optional<String> moveToTrash(String sceneId, String metaJson) {
        Path src = resolve(sceneId);
        if (src == null || !Files.isDirectory(src)) {
            return Optional.empty();
        }
        try {
            Path trash = trashDir();
            Files.createDirectories(trash);
            String stamped = sceneId + "-" + System.currentTimeMillis();
            Path target = trash.resolve(stamped);
            Files.move(src, target);
            if (metaJson != null && !metaJson.isBlank()) {
                Files.writeString(target.resolve(".meta.json"), metaJson, StandardCharsets.UTF_8);
            }
            return Optional.of(stamped);
        } catch (IOException e) {
            throw new IllegalStateException("移入回收站失败: " + e.getMessage(), e);
        }
    }

    /** 补偿：还原的 DB 重建失败时，把目录从 memory/{sceneId} 移回回收站原位。 */
    public void moveToTrashFromFailedRestore(String trashName) {
        String sceneId = trashName.substring(0, trashName.lastIndexOf('-'));
        Path restored = resolve(sceneId);
        if (restored == null || !Files.isDirectory(restored)) return;
        try {
            Files.move(restored, trashDir().resolve(trashName));
        } catch (IOException e) {
            throw new IllegalStateException("补偿移回失败: " + e.getMessage(), e);
        }
    }

    @Override
    public List<TrashItem> listTrash() {
        Path trash = trashDir();
        if (!Files.isDirectory(trash)) return List.of();
        List<TrashItem> out = new ArrayList<>();
        try (Stream<Path> files = Files.list(trash)) {
            files.filter(Files::isDirectory)
                    .filter(f -> f.getFileName().toString().contains("-"))
                    .forEach(f -> {
                        String name = f.getFileName().toString();
                        String sceneId = name.substring(0, name.lastIndexOf('-'));
                        long ts;
                        try {
                            ts = Long.parseLong(name.substring(name.lastIndexOf('-') + 1));
                        } catch (Exception e) {
                            ts = 0;
                        }
                        out.add(new TrashItem(name, sceneId, ts));
                    });
        } catch (IOException e) {
            // 读不了按空
        }
        out.sort((a, b) -> Long.compare(b.deletedAt(), a.deletedAt()));
        return out;
    }

    @Override
    public String restoreFromTrash(String trashName) {
        Path item = trashDir().resolve(trashName).normalize();
        if (!item.startsWith(trashDir()) || !Files.isDirectory(item)) {
            throw new IllegalArgumentException("回收站里没有这个条目: " + trashName);
        }
        String sceneId = trashName.substring(0, trashName.lastIndexOf('-'));
        Path target = resolve(sceneId);
        if (target != null && Files.exists(target)) {
            throw new IllegalStateException("记忆仓库里已有同名场景目录: " + sceneId + "，无法还原");
        }
        String meta = null;
        Path metaFile = item.resolve(".meta.json");
        try {
            if (Files.exists(metaFile)) {
                meta = Files.readString(metaFile, StandardCharsets.UTF_8);
            }
            Files.move(item, target);
            Files.deleteIfExists(metaFile);
        } catch (IOException e) {
            throw new IllegalStateException("还原失败: " + e.getMessage(), e);
        }
        return meta;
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
                                String fname = child.getFileName().toString();
                                if (fname.startsWith(".")) {
                                    return;   // 隐藏文件（如回收站的 .meta.json）不进树
                                }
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
