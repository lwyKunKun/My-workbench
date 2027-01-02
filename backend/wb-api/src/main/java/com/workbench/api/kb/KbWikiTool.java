package com.workbench.api.kb;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import com.workbench.api.admin.WikiRootService;
import com.workbench.infra.kb.WikiRootEntity;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * LLM-wiki 文件工具（主对话可用）：路径限制在指定 Wiki 根内，raw/ 只读。
 * rootCode 可选，默认走 is_default 根。
 */
@Component
public class KbWikiTool {

    private static final Logger log = LoggerFactory.getLogger(KbWikiTool.class);

    private static final List<String> WRITABLE_PREFIXES = List.of("wiki/", "outputs/", "log/", "audit/",
            "personal-growth/", "ai-tools/", "investing/");
    private static final List<String> WRITABLE_ROOT_FILES = List.of("CLAUDE.md", "index.md");
    private static final int READ_LIMIT = 24_000;
    private static final int LIST_LIMIT = 200;

    private final WikiRootService wikiRoots;

    public KbWikiTool(WikiRootService wikiRoots) {
        this.wikiRoots = wikiRoots;
    }

    private record RootOrError(Path root, String code, String error) {
        boolean ok() { return error == null; }
    }

    private RootOrError root(String rootCode) {
        try {
            WikiRootEntity ent = wikiRoots.require(rootCode);
            Path root = wikiRoots.resolvePath(ent.rootPath);
            if (!Files.isDirectory(root)) {
                return new RootOrError(null, ent.code, "Wiki 根目录不存在：" + root + "（code=" + ent.code + "）。请先创建目录结构。");
            }
            return new RootOrError(root, ent.code, null);
        } catch (Exception e) {
            return new RootOrError(null, null, e.getMessage() == null ? "Wiki 根不可用" : e.getMessage());
        }
    }

    /** 相对路径 → root 下绝对路径；越界/非法返回 null（errMsg 非空时优先返回错误文本） */
    private Path resolve(RootOrError r, String relative, boolean forWrite, StringBuilder err) {
        if (!r.ok()) {
            err.append(r.error());
            return null;
        }
        String rel = (relative == null ? "" : relative.trim()).replace('\\', '/');
        if (rel.isEmpty() || rel.equals(".") || rel.equals("/")) {
            err.append("请提供相对于 Wiki 根目录的路径，例如 wiki/index.md。");
            return null;
        }
        while (rel.startsWith("/")) rel = rel.substring(1);
        Path target = r.root().resolve(rel).normalize();
        if (!target.startsWith(r.root())) {
            err.append("路径越界：只允许操作 Wiki 根目录内的文件。");
            return null;
        }
        if (forWrite && !isWritable(rel)) {
            err.append("该路径不允许写入：raw/ 只读；可写范围是 wiki/、outputs/、log/、audit/ 与 CLAUDE.md。");
            return null;
        }
        return target;
    }

    private boolean isWritable(String rel) {
        String p = rel.endsWith("/") ? rel : rel + "/";
        for (String prefix : WRITABLE_PREFIXES) {
            if (p.startsWith(prefix)) return true;
        }
        for (String f : WRITABLE_ROOT_FILES) {
            if (p.equals(f + "/")) return true;
        }
        return false;
    }

    // ---------- 工具：列目录 ----------

    @Tool(name = "list_wiki", description = """
            列出个人 Wiki 根目录下某个子目录的内容（文件与子目录名、大小、修改时间）。
            path 传空或 "." 列根目录。用于编译/查询前了解 Wiki 结构，如列 wiki/、raw/articles/。""")
    public String listWiki(
            @ToolParam(description = "相对于 Wiki 根目录的路径，如 wiki/concepts；空或 . 表示根目录", required = false) String path,
            @ToolParam(description = "Wiki 根 code（如 personal）；可空，默认根", required = false) String rootCode) {
        try {
            StringBuilder err = new StringBuilder();
            RootOrError r = root(rootCode);
            Path dir = resolve(r, path == null || path.isBlank() ? "." : path, false, err);
            if (dir == null) return err.toString();
            if (!Files.isDirectory(dir)) return "该路径不是目录：" + path;
            record Entry(String name, boolean dir, long size, String mtime) {}
            List<Entry> entries = new ArrayList<>();
            try (Stream<Path> stream = Files.list(dir)) {
                stream.forEach(p -> {
                    try {
                        boolean isDir = Files.isDirectory(p);
                        long size = isDir ? 0 : Files.size(p);
                        String mtime = Files.getLastModifiedTime(p).toString().replace('T', ' ');
                        entries.add(new Entry(p.getFileName().toString(), isDir, size,
                                mtime.length() > 16 ? mtime.substring(0, 16) : mtime));
                    } catch (IOException ignored) {}
                });
            }
            if (entries.isEmpty()) return "目录为空：" + (path == null || path.isBlank() ? "." : path);
            entries.sort(Comparator.comparing((Entry e) -> !e.dir()).thenComparing(e -> e.name()));
            StringBuilder out = new StringBuilder();
            int shown = 0;
            for (Entry e : entries) {
                if (shown >= LIST_LIMIT) {
                    out.append("… 共 ").append(entries.size()).append(" 项，仅显示前 ").append(LIST_LIMIT).append(" 项\n");
                    break;
                }
                out.append(e.dir() ? "[dir]  " : "[file] ").append(e.name())
                        .append(e.dir() ? "/" : "  " + e.size() + "B  " + e.mtime())
                        .append('\n');
                shown++;
            }
            return out.toString();
        } catch (Exception e) {
            log.warn("list_wiki 失败: {}", e.getMessage());
            return "列出目录失败：" + e.getMessage();
        }
    }

    // ---------- 工具：读文件 ----------

    @Tool(name = "read_wiki", description = """
            读取个人 Wiki 中的一个 Markdown/文本文件全文（超长会截断）。
            用于读 CLAUDE.md、wiki/index.md、既有概念页、raw 素材与 audit 反馈。""")
    public String readWiki(
            @ToolParam(description = "相对于 Wiki 根目录的文件路径，如 wiki/index.md 或 index.md", required = true) String path,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            StringBuilder err = new StringBuilder();
            RootOrError r = root(rootCode);
            Path file = resolve(r, path, false, err);
            if (file == null) return err.toString();
            if (!Files.isRegularFile(file)) return "文件不存在：" + path;
            byte[] bytes = Files.readAllBytes(file);
            String text = new String(bytes, StandardCharsets.UTF_8);
            if (text.length() > READ_LIMIT) {
                return text.substring(0, READ_LIMIT)
                        + "\n\n…（内容过长已截断，共 " + text.length() + " 字符；如需后续部分请结合分节标题再读或让用户分段提供）";
            }
            return text.isEmpty() ? "（文件为空）" : text;
        } catch (Exception e) {
            log.warn("read_wiki 失败: {}", e.getMessage());
            return "读取文件失败：" + e.getMessage();
        }
    }

    // ---------- 工具：写文件 ----------

    @Tool(name = "write_wiki", description = """
            写入（创建或整体覆盖）个人 Wiki 中的一个文件。仅允许写 wiki/、outputs/、log/、audit/ 与 CLAUDE.md；
            raw/ 只读不可覆盖。content 为完整文件内容（Markdown）。追加 log 用今天日期文件 log/YYYYMMDD.md，
            先 read_wiki 读旧内容再拼接新条目后整体写回。""")
    public String writeWiki(
            @ToolParam(description = "相对于 Wiki 根目录的目标路径，如 concepts/Foo.md、log/20270101.md", required = true) String path,
            @ToolParam(description = "完整文件内容（UTF-8 Markdown 文本）", required = true) String content,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            StringBuilder err = new StringBuilder();
            RootOrError r = root(rootCode);
            Path file = resolve(r, path, true, err);
            if (file == null) return err.toString();
            if (!StringUtils.hasText(content)) return "内容不能为空（如需清空文件请改为给出最小占位内容或删除页面的 compile 方案）。";
            Files.createDirectories(file.getParent());
            boolean existed = Files.exists(file);
            Files.writeString(file, content, StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
            log.info("write_wiki {} ({} 字符)", file, content.length());
            return "✓ 已" + (existed ? "覆盖更新" : "创建") + " " + path + "（" + content.length() + " 字符）。"
                    + "按 llm_wiki 规程：记得把本次操作追加到当日 log/，并提醒用户到「个人 Wiki」页同步入库。";
        } catch (Exception e) {
            log.warn("write_wiki 失败: {}", e.getMessage());
            return "写入文件失败：" + e.getMessage();
        }
    }

    // ---------- 工具：audit 归档 ----------

    @Tool(name = "move_audit", description = """
            把已处理完的人类反馈文件从 audit/ 移入 audit/resolved/（文件名不变，永不删除）。
            仅允许 audit/ 开头且目标位于 audit/resolved/ 内。处理 audit op 的收尾动作。""")
    public String moveAudit(
            @ToolParam(description = "audit/ 下的源文件路径，如 audit/20270101-093000-foo.md", required = true) String from,
            @ToolParam(description = "目标路径，必须是 audit/resolved/ 下的同名文件", required = true) String to,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            StringBuilder err = new StringBuilder();
            RootOrError r = root(rootCode);
            Path src = resolve(r, from, false, err);
            if (src == null) return err.toString();
            Path dst = resolve(r, to, true, err);
            if (dst == null) return err.toString();
            String f = from.trim().replace('\\', '/');
            String t = to.trim().replace('\\', '/');
            if (!f.startsWith("audit/") || f.startsWith("audit/resolved/")) {
                return "源文件必须位于 audit/ 下（resolved 之外的待处理反馈）。";
            }
            if (!t.startsWith("audit/resolved/")) {
                return "目标必须位于 audit/resolved/ 下。";
            }
            if (!Files.isRegularFile(src)) return "源文件不存在：" + from;
            if (Files.exists(dst)) return "目标已存在，不要覆盖历史归档：" + to;
            Files.createDirectories(dst.getParent());
            Files.move(src, dst, StandardCopyOption.ATOMIC_MOVE);
            log.info("move_audit {} -> {}", from, to);
            return "✓ 已归档 " + from + " → " + to + "。记得在当日 log/ 追加 audit 处理记录。";
        } catch (Exception e) {
            log.warn("move_audit 失败: {}", e.getMessage());
            return "归档失败：" + e.getMessage();
        }
    }

    /** 当前时间字符串（log 提示用） */
    private static String now() {
        return LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"));
    }
}
