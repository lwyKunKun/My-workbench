package com.workbench.api.admin;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.WikiPageEntity;
import com.workbench.infra.kb.WikiPageJpa;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * LLM-wiki 页面真源（数据库）：浏览树/读取/写入/移动/删除全部走 pw_wiki_page。
 * 逻辑路径即浏览树（目录由 path 推导）；首访自动从旧磁盘目录种子迁移（存在才迁，迁完磁盘即弃用）。
 */
@Service
public class WikiPageService {

    /** 与磁盘时代一致的写入白名单：wiki/ outputs/ log/ audit/ 分类目录 与根级 CLAUDE.md、index.md */
    private static final List<String> WRITABLE_PREFIXES = List.of(
            "wiki/", "outputs/", "log/", "audit/", "personal-growth/", "ai-tools/", "investing/");
    private static final List<String> WRITABLE_ROOT_FILES = List.of("CLAUDE.md", "index.md");
    /** 辅助目录（main 同步排除） */
    private static final List<String> AUX_DIRS = List.of("raw", "log", "audit", "outputs");

    private final WikiPageJpa pages;
    private final String legacyWikiRoot;

    public WikiPageService(WikiPageJpa pages,
                           @Value("${workbench.wiki-root:}") String legacyWikiRoot) {
        this.pages = pages;
        this.legacyWikiRoot = legacyWikiRoot == null ? "" : legacyWikiRoot.trim();
    }

    public record PageData(WikiPageEntity page, boolean skipped) {}

    // ---------- 种子迁移（幂等，仅 personal 根空表且磁盘目录存在时执行一次） ----------

    @Transactional
    public void ensureSeed(String rootCode, String by) {
        if (pages.countByRootCode(rootCode) > 0) return;
        if (!FALLBACK_ROOT.equals(rootCode) || !StringUtils.hasText(legacyWikiRoot)) return;
        String p = legacyWikiRoot;
        if (p.startsWith("~")) p = System.getProperty("user.home") + p.substring(1);
        Path root = Path.of(p).normalize();
        if (!Files.isDirectory(root)) return;
        try (var stream = Files.walk(root)) {
            stream.filter(Files::isRegularFile)
                    .filter(f -> f.getFileName().toString().toLowerCase().endsWith(".md"))
                    .forEach(f -> {
                        try {
                            String rel = root.relativize(f).toString().replace('\\', '/');
                            String content = Files.readString(f, StandardCharsets.UTF_8);
                            if (StringUtils.hasText(content.strip())) {
                                upsert(rootCode, rel, content, "seed", by, false);
                            }
                        } catch (Exception ignored) {}
                    });
        } catch (Exception e) {
            throw new ServiceException("迁移旧 Wiki 目录失败：" + e.getMessage());
        }
    }

    private static final String FALLBACK_ROOT = "personal";

    // ---------- 浏览树：由逻辑路径推导目录与文件 ----------

    public record FsEntry(String name, String relPath, boolean dir, long size, long modifiedAt) {}

    public List<FsEntry> listTree(String rootCode, String dir) {
        ensureSeed(rootCode, "system");
        String prefix = normalizeDir(dir);
        List<WikiPageEntity> all = prefix.isEmpty()
                ? pages.findByRootCodeOrderByPathAsc(rootCode)
                : pages.findByRootCodeAndPathStartingWithOrderByPathAsc(rootCode, prefix + "/");
        Map<String, FsEntry> out = new LinkedHashMap<>();
        for (WikiPageEntity p : all) {
            String rel = p.path;
            if (!prefix.isEmpty()) {
                if (!rel.startsWith(prefix + "/")) continue;
                rel = rel.substring(prefix.length() + 1);
            }
            if (rel.isBlank()) continue;
            int slash = rel.indexOf('/');
            if (slash > 0) {
                String sub = rel.substring(0, slash);
                String childPath = prefix.isEmpty() ? sub : prefix + "/" + sub;
                out.putIfAbsent(childPath, new FsEntry(sub, childPath, true, 0,
                        p.updateTime == null ? 0 : p.updateTime.toEpochMilli()));
            } else {
                out.put(rel, new FsEntry(rel, p.path, false,
                        p.content == null ? 0 : p.content.getBytes(StandardCharsets.UTF_8).length,
                        p.updateTime == null ? 0 : p.updateTime.toEpochMilli()));
            }
        }
        List<FsEntry> list = new ArrayList<>(out.values());
        list.sort(Comparator
                .comparing(FsEntry::dir).reversed()
                .thenComparing(e -> e.name().toLowerCase()));
        return list;
    }

    private static String normalizeDir(String dir) {
        String d = dir == null ? "" : dir.trim().replace('\\', '/');
        while (d.startsWith("/")) d = d.substring(1);
        while (d.endsWith("/")) d = d.substring(0, d.length() - 1);
        if (d.equals(".") || d.equals("wiki-kb")) d = "";
        if (d.contains("..")) throw new ServiceException("路径不能包含 ..");
        return d;
    }

    // ---------- 读取 / 写入 / 移动 ----------

    public WikiPageEntity read(String rootCode, String path) {
        String norm = normalizePath(path);
        return pages.findByRootCodeAndPath(rootCode, norm)
                .orElseThrow(() -> new ServiceException("文件不存在：" + norm));
    }

    public String readContentOrNull(String rootCode, String path) {
        String norm;
        try {
            norm = normalizePath(path);
        } catch (Exception e) {
            return null;
        }
        return pages.findByRootCodeAndPath(rootCode, norm)
                .map(p -> p.content)
                .orElse(null);
    }

    /** 写入（创建/整体覆盖）。override=false 时同路径已存在则跳过；promote 来源允许写 raw/notes/ */
    public PageData write(String rootCode, String path, String content, String source,
                          String by, boolean override) {
        String norm = normalizePath(path);
        ensureWritable(norm, source);
        if (!StringUtils.hasText(content)) throw new ServiceException("内容不能为空");
        WikiPageEntity db = pages.findByRootCodeAndPath(rootCode, norm).orElse(null);
        if (db != null && !override) {
            return new PageData(db, true);
        }
        boolean existed = db != null;
        if (db == null) {
            db = new WikiPageEntity();
            db.rootCode = rootCode;
            db.path = norm;
            db.createTime = Instant.now();
            db.createBy = by;
        }
        db.title = guessTitle(content, norm);
        db.content = content;
        db.source = StringUtils.hasText(source) ? source : "manual";
        db.contentHash = sha256(content.getBytes(StandardCharsets.UTF_8));
        db.updateTime = Instant.now();
        db.updateBy = by;
        return new PageData(pages.save(db), false);
    }

    @Transactional
    public PageData upsert(String rootCode, String path, String content, String source, String by, boolean override) {
        return write(rootCode, path, content, source, by, override);
    }

    /** 移动（audit 归档：audit/ → audit/resolved/，不改内容） */
    @Transactional
    public void move(String rootCode, String from, String to, String by) {
        String f = normalizePath(from);
        String t = normalizePath(to);
        if (!f.startsWith("audit/") || f.startsWith("audit/resolved/")) {
            throw new ServiceException("源必须位于 audit/ 下（resolved 之外的待处理反馈）");
        }
        if (!t.startsWith("audit/resolved/")) throw new ServiceException("目标必须位于 audit/resolved/ 下");
        WikiPageEntity db = pages.findByRootCodeAndPath(rootCode, f)
                .orElseThrow(() -> new ServiceException("源文件不存在：" + from));
        if (pages.findByRootCodeAndPath(rootCode, t).isPresent()) {
            throw new ServiceException("目标已存在，不要覆盖历史归档：" + to);
        }
        db.path = t;
        db.updateBy = by;
        db.updateTime = Instant.now();
        pages.save(db);
    }

    @Transactional
    public void delete(String rootCode, String path) {
        pages.deleteByRootCodeAndPath(rootCode, normalizePath(path));
    }

    /** 同步用：枚举页面（main=排除 raw/log/audit/outputs；raw=仅 raw/） */
    public List<WikiPageEntity> pagesForSync(String rootCode, String subdir) {
        ensureSeed(rootCode, "system");
        List<WikiPageEntity> all = pages.findByRootCodeOrderByPathAsc(rootCode);
        List<WikiPageEntity> out = new ArrayList<>();
        for (WikiPageEntity p : all) {
            if ("main".equals(subdir) || "wiki".equals(subdir)) {
                if (underAux(p.path)) continue;
            }
            if ("raw".equals(subdir) && !p.path.startsWith("raw/")) continue;
            out.add(p);
        }
        return out;
    }

    public boolean underAux(String path) {
        for (String part : path.split("/")) {
            if (AUX_DIRS.contains(part)) return true;
        }
        return false;
    }

    /** 供 promote/draft 生成不冲突的路径：同名时自动 -2、-3 */
    public String uniquePath(String rootCode, String path) {
        String norm = normalizePath(path);
        if (pages.findByRootCodeAndPath(rootCode, norm).isEmpty()) return norm;
        String name = norm;
        String ext = "";
        int dot = norm.lastIndexOf('.');
        if (dot > 0) {
            name = norm.substring(0, dot);
            ext = norm.substring(dot);
        }
        for (int i = 2; ; i++) {
            String candidate = name + "-" + i + ext;
            if (pages.findByRootCodeAndPath(rootCode, candidate).isEmpty()) return candidate;
        }
    }

    // ---------- 内部 ----------

    private void ensureWritable(String path, String source) {
        // 「提升到 Wiki」写素材区 raw/notes/（人工主动写入，不受 AI 只读约束）
        if ("promote".equals(source) && path.startsWith("raw/notes/")) return;
        String p = path.endsWith("/") ? path : path + "/";
        for (String prefix : WRITABLE_PREFIXES) {
            if (p.startsWith(prefix)) return;
        }
        for (String f : WRITABLE_ROOT_FILES) {
            if (p.equals(f + "/")) return;
        }
        throw new ServiceException("该路径不允许写入：raw/ 只读（素材请用「提升到 Wiki」）；"
                + "可写范围是 wiki/、outputs/、log/、audit/、分类目录与 CLAUDE.md/index.md。");
    }

    private static String normalizePath(String path) {
        String s = path == null ? "" : path.trim().replace('\\', '/');
        while (s.startsWith("/")) s = s.substring(1);
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.isBlank()) throw new ServiceException("请提供相对路径，例如 index.md");
        if (s.contains("..")) throw new ServiceException("路径不能包含 ..");
        if (s.length() > 500) throw new ServiceException("路径过长");
        return s;
    }

    private static String guessTitle(String content, String path) {
        for (String line : content.split("\n")) {
            String t = line.strip();
            if (t.startsWith("#")) {
                t = t.replaceFirst("^#{1,6}\\s*", "").strip();
                if (!t.isEmpty()) return t.length() > 200 ? t.substring(0, 200) : t;
            }
        }
        String base = path.substring(path.lastIndexOf('/') + 1);
        return base.endsWith(".md") || base.endsWith(".txt") ? base.substring(0, base.length() - 3) : base;
    }

    public static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new ServiceException("计算哈希失败");
        }
    }

    /** 同步统计输出 */
    public Map<String, Object> statOf(String rootCode) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("pages", pages.countByRootCode(rootCode));
        return m;
    }
}
