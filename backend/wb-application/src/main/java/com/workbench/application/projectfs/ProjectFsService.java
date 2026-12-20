package com.workbench.application.projectfs;

import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.stream.Stream;

/**
 * 项目目录（场景绑定的真实磁盘目录）：浏览 / 新建 / 上传。
 *
 * 安全模型：白名单式绑定——每个场景最多绑定一个 project_root（scenes.project_root，
 * 由运行时导入器或配置注入），所有文件操作都 resolve 后强制落在该目录内。
 * 仅管理员可操作（Controller 层拦截）。
 */
@Service
public class ProjectFsService {

    public record Entry(String name, String relPath, boolean dir, long size, long modifiedAt) {
    }

    public record FileBody(byte[] bytes, String contentType) {
    }

    private final SceneRepository scenes;

    public ProjectFsService(SceneRepository scenes) {
        this.scenes = scenes;
    }

    /** 场景绑定的目录（含 ~ 展开）；未绑定抛异常。 */
    private Path rootOf(String sceneId) {
        Scene s = scenes.findById(sceneId)
                .orElseThrow(() -> new NoSuchElementException("场景不存在: " + sceneId));
        String pr = s.projectRoot() == null ? "" : s.projectRoot().trim();
        if (pr.isEmpty()) {
            throw new IllegalStateException("该场景没有绑定项目目录");
        }
        if (pr.startsWith("~")) {
            pr = System.getProperty("user.home") + pr.substring(1);
        }
        Path root = Path.of(pr).normalize();
        if (!Files.isDirectory(root)) {
            throw new IllegalStateException("绑定的目录不存在: " + pr);
        }
        return root;
    }

    /** 相对路径 → 安全绝对路径（越界一律拒绝）。 */
    private Path safe(Path root, String rel) {
        String r = rel == null ? "" : rel.trim();
        Path p = root.resolve(r).normalize();
        if (!p.startsWith(root)) {
            throw new IllegalArgumentException("路径越界（超出绑定的项目目录）");
        }
        return p;
    }

    /** 列出目录内容（文件夹在前，名称排序）。 */
    public List<Entry> list(String sceneId, String rel) {
        Path root = rootOf(sceneId);
        Path dir = safe(root, rel);
        if (!Files.isDirectory(dir)) {
            throw new IllegalArgumentException("目录不存在: " + rel);
        }
        List<Entry> out = new ArrayList<>();
        try (Stream<Path> files = Files.list(dir)) {
            files.forEach(child -> {
                // macOS 等系统会在目录里塞 .DS_Store/.localized 之类的隐藏元数据文件，
                // 对用户无意义——列表直接过滤
                if (child.getFileName().toString().startsWith(".")) {
                    return;
                }
                boolean isDir = Files.isDirectory(child);
                long size = 0;
                long mtime = 0;
                try {
                    if (!isDir) size = Files.size(child);
                    mtime = Files.getLastModifiedTime(child).toMillis();
                } catch (IOException e) { /* 忽略单条 */ }
                out.add(new Entry(child.getFileName().toString(),
                        root.relativize(child).toString(), isDir, size, mtime));
            });
        } catch (IOException e) {
            throw new IllegalStateException("目录读取失败: " + e.getMessage(), e);
        }
        out.sort(Comparator.comparing(Entry::dir).reversed().thenComparing(Entry::name));
        return out;
    }

    /** 新建文件夹或文件。 */
    public void create(String sceneId, String rel, String name, boolean dir, String content) {
        Path root = rootOf(sceneId);
        String safeName = sanitizeName(name);
        Path target = safe(root, rel).resolve(safeName).normalize();
        if (!target.startsWith(root)) {
            throw new IllegalArgumentException("路径越界");
        }
        if (Files.exists(target)) {
            throw new IllegalStateException(safeName + " 已经存在");
        }
        try {
            if (dir) {
                Files.createDirectories(target);
            } else {
                Files.createDirectories(target.getParent());
                Files.writeString(target, content == null ? "" : content, StandardCharsets.UTF_8);
            }
        } catch (IOException e) {
            throw new IllegalStateException("创建失败: " + e.getMessage(), e);
        }
    }

    /** 上传文件（二进制）。 */
    public void upload(String sceneId, String rel, String filename, byte[] bytes) {
        Path root = rootOf(sceneId);
        String safeName = sanitizeName(filename);
        Path target = safe(root, rel).resolve(safeName).normalize();
        if (!target.startsWith(root)) {
            throw new IllegalArgumentException("路径越界");
        }
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException e) {
            throw new IllegalStateException("上传写盘失败: " + e.getMessage(), e);
        }
    }

    /** 删除文件/文件夹：移入绑定目录内的 .trash（可找回），不真删。 */
    public void delete(String sceneId, String rel) {
        Path root = rootOf(sceneId);
        Path target = safe(root, rel);
        if (target.equals(root)) {
            throw new IllegalArgumentException("不能删除绑定的根目录");
        }
        if (!Files.exists(target)) {
            throw new IllegalArgumentException("不存在: " + rel);
        }
        try {
            Path trash = root.resolve(".trash");
            Files.createDirectories(trash);
            Files.move(target, trash.resolve(System.currentTimeMillis() + "-" + target.getFileName()));
        } catch (IOException e) {
            throw new IllegalStateException("删除失败（已尝试移入 .trash）: " + e.getMessage(), e);
        }
    }

    /** 重命名文件/文件夹（同目录内改名，重名拒绝）。 */
    public void rename(String sceneId, String rel, String newName) {
        Path root = rootOf(sceneId);
        Path target = safe(root, rel);
        if (target.equals(root)) {
            throw new IllegalArgumentException("不能重命名绑定的根目录");
        }
        Path renamed = target.getParent().resolve(sanitizeName(newName));
        if (!renamed.startsWith(root)) {
            throw new IllegalArgumentException("新名字不合法");
        }
        if (Files.exists(renamed)) {
            throw new IllegalStateException(newName + " 已经存在");
        }
        try {
            Files.move(target, renamed);
        } catch (IOException e) {
            throw new IllegalStateException("重命名失败: " + e.getMessage(), e);
        }
    }

    /** 读文件内容（预览/下载）。 */
    public FileBody raw(String sceneId, String rel) {
        Path root = rootOf(sceneId);
        Path target = safe(root, rel);
        if (!Files.isRegularFile(target)) {
            throw new IllegalArgumentException("文件不存在: " + rel);
        }
        try {
            byte[] bytes = Files.readAllBytes(target);
            return new FileBody(bytes, contentType(target.getFileName().toString()));
        } catch (IOException e) {
            throw new IllegalStateException("读取失败: " + e.getMessage(), e);
        }
    }

    private static String sanitizeName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.contains("/") || n.contains("\\") || n.contains("..")
                || n.equals(".") || n.equals("..")) {
            throw new IllegalArgumentException("文件名不合法: " + name);
        }
        return n;
    }

    private static String contentType(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".txt") || n.endsWith(".md")) return "text/plain; charset=utf-8";
        return "application/octet-stream";
    }
}
