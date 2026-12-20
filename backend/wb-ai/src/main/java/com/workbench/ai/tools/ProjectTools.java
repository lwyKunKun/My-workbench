package com.workbench.ai.tools;

import com.workbench.ai.ToolTracer;
import com.workbench.application.projectfs.ProjectFsService;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

import java.nio.charset.StandardCharsets;
import java.util.stream.Collectors;

/**
 * 项目目录工具 —— 场景绑定的真实磁盘目录（白名单：scenes.project_root 之内）。
 * 只开放给已绑定 project_root 的场景；未绑定调用会返回明确错误。
 * 写操作仅管理员可用（与权限门同款）。
 */
public class ProjectTools {

    private final ProjectFsService projectFs;
    private final String sceneId;
    private final ToolTracer tracer;
    private final boolean admin;

    public ProjectTools(ProjectFsService projectFs, String sceneId,
                        ToolTracer tracer, boolean admin) {
        this.projectFs = projectFs;
        this.sceneId = sceneId;
        this.tracer = tracer;
        this.admin = admin;
    }

    @Tool(description = "列出场景绑定的项目目录内容。dir 是相对绑定根的子路径（空串=根）。"
            + "返回文件/文件夹列表。场景未绑定项目目录时会报错。")
    public String listProjectFiles(
            @ToolParam(description = "相对绑定根的子路径，空串表示根目录") String dir) {
        String d = dir == null ? "" : dir;
        return tracer.run("list_project_files", "列项目目录 " + (d.isBlank() ? "（根）" : d), () -> {
            try {
                var entries = projectFs.list(sceneId, d);
                if (entries.isEmpty()) return "（空目录）";
                return entries.stream()
                        .map(e -> (e.dir() ? "📁 " : "📄 ") + e.name()
                                + (e.dir() ? "/" : "  " + fmtSize(e.size())))
                        .collect(Collectors.joining("\n"));
            } catch (Exception e) {
                return "⛔ " + e.getMessage();
            }
        });
    }

    @Tool(description = "读场景项目目录里的文本文件（相对路径）。大文件只返回前 8000 字。"
            + "二进制文件（图片/PDF）返回提示而非内容。")
    public String readProjectFile(
            @ToolParam(description = "相对绑定根的文件路径，如 2024/发票登记.md") String path) {
        return tracer.run("read_project_file", "读项目文件 " + path, () -> {
            try {
                var body = projectFs.raw(sceneId, path);
                String ct = body.contentType() == null ? "" : body.contentType();
                if (ct.startsWith("image/") || ct.equals("application/pdf")
                        || ct.equals("application/octet-stream")) {
                    return "（二进制文件，" + ct + "，大小 " + body.bytes().length
                            + " 字节——无法作为文本返回。请用项目目录面板预览。）";
                }
                String text = new String(body.bytes(), StandardCharsets.UTF_8);
                if (text.length() > 8000) {
                    return text.substring(0, 8000) + "\n…（已截断，全文 " + text.length() + " 字）";
                }
                return text;
            } catch (Exception e) {
                return "⛔ " + e.getMessage();
            }
        });
    }

    @Tool(description = "在项目目录里写/覆盖一个文本文件（相对路径）。仅管理员。"
            + "父目录不存在会自动创建。用于整理发票登记、写 README、更新索引等。")
    public String writeProjectFile(
            @ToolParam(description = "相对绑定根的文件路径") String path,
            @ToolParam(description = "完整文本内容") String content) {
        if (!admin) {
            return tracer.run("write_project_file", "写项目文件（被拒）",
                    () -> "⛔ 写入项目目录仅对管理员账号开放");
        }
        return tracer.run("write_project_file", "写项目文件 " + path, () -> {
            try {
                // 拆出父目录 + 文件名
                String parent = "";
                String name = path;
                int slash = path.lastIndexOf('/');
                if (slash >= 0) {
                    parent = path.substring(0, slash);
                    name = path.substring(slash + 1);
                }
                // 已存在则先删再写（create 拒绝重名）
                try {
                    projectFs.delete(sceneId, path);
                } catch (Exception ignore) { /* 不存在就跳过 */ }
                projectFs.create(sceneId, parent, name, false, content == null ? "" : content);
                return "✓ 已写入 " + path + "（" + (content == null ? 0 : content.length()) + " 字）";
            } catch (Exception e) {
                return "⛔ " + e.getMessage();
            }
        });
    }

    @Tool(description = "在项目目录里新建文件夹。仅管理员。")
    public String createProjectDir(
            @ToolParam(description = "父目录相对路径（空=根）") String parentDir,
            @ToolParam(description = "新文件夹名") String name) {
        if (!admin) {
            return "⛔ 新建文件夹仅对管理员账号开放";
        }
        return tracer.run("create_project_dir", "建项目文件夹 " + name, () -> {
            try {
                projectFs.create(sceneId, parentDir == null ? "" : parentDir, name, true, null);
                return "✓ 已建文件夹 " + (parentDir == null || parentDir.isBlank() ? name : parentDir + "/" + name);
            } catch (Exception e) {
                return "⛔ " + e.getMessage();
            }
        });
    }

    private static String fmtSize(long bytes) {
        if (bytes < 1024) return bytes + "B";
        if (bytes < 1024 * 1024) return String.format("%.1fK", bytes / 1024.0);
        return String.format("%.1fM", bytes / (1024.0 * 1024));
    }
}
