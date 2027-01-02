package com.workbench.api.kb;

import com.workbench.api.admin.WikiPageService;
import com.workbench.api.admin.WikiRootService;
import com.workbench.infra.kb.WikiRootEntity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * LLM-wiki 文件工具（主对话可用）：页面真源在数据库 pw_wiki_page，逻辑路径即浏览树。
 * rootCode 可选（默认根）；raw/ 前缀只读（素材经「提升到 Wiki」写入）；
 * 写入白名单：wiki/ outputs/ log/ audit/ 分类目录 与 CLAUDE.md、index.md；
 * audit 反馈处理用 move_audit 移入 audit/resolved/（不提供删除）。
 * 工具方法不抛异常，失败返回友好文本让模型降级。
 */
@Component
public class KbWikiTool {

    private static final Logger log = LoggerFactory.getLogger(KbWikiTool.class);

    private final WikiPageService wikiPages;
    private final WikiRootService wikiRoots;

    public KbWikiTool(WikiPageService wikiPages, WikiRootService wikiRoots) {
        this.wikiPages = wikiPages;
        this.wikiRoots = wikiRoots;
    }

    private record RootOrError(String code, String error) {
        boolean ok() { return error == null; }
    }

    private RootOrError root(String rootCode) {
        try {
            WikiRootEntity ent = wikiRoots.require(rootCode);
            return new RootOrError(ent.code, null);
        } catch (Exception e) {
            return new RootOrError(null, e.getMessage() == null ? "Wiki 根不可用" : e.getMessage());
        }
    }

    private PathErr resolve(String rootCode, String relative, boolean forWrite, StringBuilder err) {
        RootOrError r = root(rootCode);
        if (!r.ok()) {
            err.append(r.error());
            return new PathErr(null, null);
        }
        String rel;
        try {
            rel = relative == null ? "" : relative.trim().replace('\\', '/');
            while (rel.startsWith("/")) rel = rel.substring(1);
            if (rel.contains("..")) {
                err.append("路径不能包含 ..");
                return new PathErr(null, null);
            }
        } catch (Exception e) {
            err.append("路径不合法");
            return new PathErr(null, null);
        }
        return new PathErr(rel, r.code());
    }

    private record PathErr(String rel, String code) {}

    // ---------- 工具：列目录 ----------

    @Tool(name = "list_wiki", description = """
            列出个人 Wiki 某个子目录的内容（文件与子目录名）。path 传空或 "." 列根目录。
            用于编译/查询前了解 Wiki 结构，如列 wiki/、raw/articles/。""")
    public String listWiki(
            @ToolParam(description = "相对于 Wiki 根目录的路径，如 personal-growth/concepts；空或 . 表示根目录", required = false) String path,
            @ToolParam(description = "Wiki 根 code（如 personal）；可空，默认根", required = false) String rootCode) {
        try {
            PathErr p = resolve(rootCode, path == null || path.isBlank() ? "." : path, false, new StringBuilder());
            if (p.rel() == null) return p == null || p.rel() != null ? "参数不合法。" : "参数不合法。";
            if (p.code() == null) return "Wiki 根不可用。";
            var entries = wikiPages.listTree(p.code(), p.rel());
            if (entries.isEmpty()) return "目录为空：" + (path == null || path.isBlank() ? "." : path);
            StringBuilder out = new StringBuilder();
            int shown = 0;
            for (var e : entries) {
                if (shown >= 200) {
                    out.append("… 共 ").append(entries.size()).append(" 项，仅显示前 200 项\n");
                    break;
                }
                out.append(e.dir() ? "[dir]  " : "[file] ").append(e.name())
                        .append(e.dir() ? "/" : "  " + e.size() + "B")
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
            读取个人 Wiki 中一个 Markdown/文本文件的全文（超长会截断）。
            用于读 CLAUDE.md、index.md、既有概念页、raw 素材与 audit 反馈。""")
    public String readWiki(
            @ToolParam(description = "相对于 Wiki 根目录的文件路径，如 index.md 或 personal-growth/concepts/Foo.md", required = true) String path,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            PathErr p = resolve(rootCode, path, false, new StringBuilder());
            if (p.rel() == null || p.code() == null) return p.rel() == null ? "参数不合法。" : "Wiki 根不可用。";
            String content = wikiPages.readContentOrNull(p.code(), p.rel());
            if (content == null) return "文件不存在：" + path;
            if (content.length() > 24_000) {
                return content.substring(0, 24_000)
                        + "\n\n…（内容过长已截断，共 " + content.length() + " 字符；如需后续部分请按分节标题再读）";
            }
            return content.isEmpty() ? "（文件为空）" : content;
        } catch (Exception e) {
            log.warn("read_wiki 失败: {}", e.getMessage());
            return "读取文件失败：" + e.getMessage();
        }
    }

    // ---------- 工具：写文件 ----------

    @Tool(name = "write_wiki", description = """
            写入（创建或整体覆盖）个人 Wiki 中的一个文件。仅允许写 wiki/、outputs/、log/、audit/、
            personal-growth/ 等分类目录与 CLAUDE.md、index.md；raw/ 只读不可写。content 为完整 Markdown。
            追加 log：先 read_wiki 读当日 log/YYYYMMDD.md 旧内容，拼接新条目后整体写回。""")
    public String writeWiki(
            @ToolParam(description = "相对于 Wiki 根目录的目标路径，如 concepts/Foo.md、log/20270101.md", required = true) String path,
            @ToolParam(description = "完整文件内容（UTF-8 Markdown 文本）", required = true) String content,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            PathErr p = resolve(rootCode, path, true, new StringBuilder());
            if (p.rel() == null || p.code() == null) {
                StringBuilder err = new StringBuilder();
                resolve(rootCode, path, true, err);
                return err.toString();
            }
            if (!StringUtils.hasText(content)) return "内容不能为空。";
            var outcome = wikiPages.write(p.code(), p.rel(), content, "compile", "ai:kb-chat", true);
            log.info("write_wiki {} ({} 字符)", outcome.page().path, content.length());
            String verb = outcome.skipped() ? "（同名已存在，未覆盖）" : "已写入";
            return "✓ " + verb + " " + outcome.page().path + "（" + content.length() + " 字符）。"
                    + "按 llm_wiki 规程：记得把本次操作追加到当日 log/，并提醒用户到「个人 Wiki」页同步入库。";
        } catch (Exception e) {
            log.warn("write_wiki 失败: {}", e.getMessage());
            return "写入文件失败：" + e.getMessage();
        }
    }

    // ---------- 工具：audit 归档 ----------

    @Tool(name = "move_audit", description = """
            把已处理完的人类反馈文件从 audit/ 移入 audit/resolved/（永不删除）。
            仅允许 audit/ 开头且目标位于 audit/resolved/ 内。处理 audit op 的收尾动作。""")
    public String moveAudit(
            @ToolParam(description = "audit/ 下的源文件路径，如 audit/20270101-093000-foo.md", required = true) String from,
            @ToolParam(description = "目标路径，必须是 audit/resolved/ 下的同名文件", required = true) String to,
            @ToolParam(description = "Wiki 根 code；可空，默认根", required = false) String rootCode) {
        try {
            String code = root(rootCode).code();
            if (code == null) return "Wiki 根不可用。";
            wikiPages.move(code, from, to, "ai:kb-chat");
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
