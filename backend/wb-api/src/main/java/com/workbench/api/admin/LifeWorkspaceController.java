package com.workbench.api.admin;

import com.workbench.api.kb.KbIngestService;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import com.workbench.infra.kb.WikiRootEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * 工作台「生活 / 知识」BFF（Sa-Token 登录）：
 * 多 Wiki 根浏览 + ingest 到各根绑定的 kb_space。
 * 阅读书架见 ReadingController；物业费见 OSS + property-fees 页。
 */
@RestController
@RequestMapping("/life")
public class LifeWorkspaceController {

    private final KbIngestService ingest;
    private final com.workbench.infra.kb.KbDocumentJpa documents;
    private final com.workbench.infra.m4.FlashNoteJpa flashNotes;
    private final KbSpaceJpa spaces;
    private final WikiRootService wikiRoots;

    public LifeWorkspaceController(KbIngestService ingest, com.workbench.infra.kb.KbDocumentJpa documents,
                                   com.workbench.infra.m4.FlashNoteJpa flashNotes,
                                   KbSpaceJpa spaces, WikiRootService wikiRoots) {
        this.ingest = ingest;
        this.documents = documents;
        this.flashNotes = flashNotes;
        this.spaces = spaces;
        this.wikiRoots = wikiRoots;
    }

    public record FsEntry(String name, String relPath, boolean dir, long size, long modifiedAt) {
    }

    /** 启用中的 Wiki 根列表（选择器） */
    @GetMapping("/wiki/roots")
    public R<List<Map<String, Object>>> wikiRoots() {
        SecurityUtils.getLoginUser();
        return R.ok(wikiRoots.listEnabled());
    }

    /** 全部 Wiki 根（含停用，管理用） */
    @GetMapping("/wiki/roots/all")
    public R<List<Map<String, Object>>> wikiRootsAll() {
        SecurityUtils.getLoginUser();
        return R.ok(wikiRoots.listAll());
    }

    @PostMapping("/wiki/roots")
    public R<Map<String, Object>> wikiRootAdd(@RequestBody WikiRootEntity body) {
        SecurityUtils.getLoginUser();
        return R.ok(wikiRoots.toVo(wikiRoots.save(body, true)));
    }

    @PutMapping("/wiki/roots/{id:\\d+}")
    public R<Map<String, Object>> wikiRootEdit(@PathVariable Long id, @RequestBody WikiRootEntity body) {
        SecurityUtils.getLoginUser();
        body.id = id;
        return R.ok(wikiRoots.toVo(wikiRoots.save(body, false)));
    }

    @DeleteMapping("/wiki/roots/{id:\\d+}")
    public R<Void> wikiRootRemove(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        wikiRoots.delete(id);
        return R.ok();
    }

    @GetMapping("/wiki/list")
    public R<List<FsEntry>> wikiList(@RequestParam(required = false, defaultValue = "") String dir,
                                     @RequestParam(required = false) String rootCode) {
        SecurityUtils.getLoginUser();
        Path root = wikiRoot(rootCode);
        Path target = safeResolve(root, dir == null ? "" : dir);
        if (!Files.isDirectory(target)) {
            throw new ServiceException("目录不存在");
        }
        List<FsEntry> out = new ArrayList<>();
        try (Stream<Path> stream = Files.list(target)) {
            stream.filter(p -> !p.getFileName().toString().startsWith("."))
                    .forEach(p -> {
                        try {
                            boolean isDir = Files.isDirectory(p);
                            long size = isDir ? 0L : Files.size(p);
                            long mtime = Files.getLastModifiedTime(p).toMillis();
                            String rel = root.relativize(p).toString().replace('\\', '/');
                            out.add(new FsEntry(p.getFileName().toString(), rel, isDir, size, mtime));
                        } catch (IOException ignored) {
                            // 跳过无法读取的条目
                        }
                    });
        } catch (IOException e) {
            throw new ServiceException("读取 Wiki 目录失败：" + e.getMessage());
        }
        out.sort(Comparator
                .comparing(FsEntry::dir).reversed()
                .thenComparing(e -> e.name().toLowerCase()));
        return R.ok(out);
    }

    @GetMapping("/wiki/raw")
    public org.springframework.http.ResponseEntity<byte[]> wikiRaw(@RequestParam String path,
                                                                    @RequestParam(required = false) String rootCode) {
        SecurityUtils.getLoginUser();
        Path root = wikiRoot(rootCode);
        Path file = safeResolve(root, path);
        if (!Files.isRegularFile(file)) {
            throw new ServiceException("文件不存在");
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            String name = file.getFileName().toString().toLowerCase();
            String ct = name.endsWith(".md") || name.endsWith(".txt")
                    ? "text/plain; charset=utf-8"
                    : "application/octet-stream";
            return org.springframework.http.ResponseEntity.ok()
                    .header("Content-Type", ct)
                    .body(bytes);
        } catch (IOException e) {
            throw new ServiceException("读取文件失败：" + e.getMessage());
        }
    }

    @PostMapping("/wiki/ingest")
    public R<Map<String, Object>> wikiIngest(@RequestBody(required = false) Map<String, Object> body) {
        var loginUser = SecurityUtils.getLoginUser();
        String by = loginUser.getUsername();
        // main=默认同步（整个知识树，排除 raw/log/audit/outputs 等辅助目录）；raw=原文（高噪声需确认）；wiki/kb 兼容旧布局
        String subdir = body == null || body.get("subdir") == null ? "main"
                : String.valueOf(body.get("subdir")).trim();
        if (!List.of("main", "wiki", "raw", "kb").contains(subdir)) {
            throw new ServiceException("subdir 只能是 main / wiki / raw / kb");
        }
        String rootCode = body == null || body.get("rootCode") == null ? null
                : String.valueOf(body.get("rootCode")).trim();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        Long spaceId = wikiRoots.ensureSpace(rootEnt, by);
        Path root = wikiRoots.requirePath(rootEnt);
        Path scan = "main".equals(subdir) ? root : root.resolve(subdir).normalize();
        if (!Files.isDirectory(scan)) {
            throw new ServiceException("Wiki 目录不存在：" + scan.getFileName());
        }
        String sourceType = "raw".equals(subdir) ? "raw_sync" : "wiki_sync";
        final int[] ok = {0}, failed = {0}, skipped = {0}, removed = {0};
        List<String> errors = new java.util.concurrent.CopyOnWriteArrayList<>();
        java.util.Set<String> seenPaths = new java.util.HashSet<>();
        try (Stream<Path> stream = Files.walk(scan)) {
            List<Path> files = stream.filter(Files::isRegularFile)
                    .filter(p -> {
                        String n = p.getFileName().toString().toLowerCase();
                        return n.endsWith(".md") || n.endsWith(".txt");
                    })
                    // main 模式排除辅助目录（原文/日志/反馈/问答沉淀不进检索索引）
                    .filter(p -> !"main".equals(subdir) || !underAuxDir(root, p))
                    .toList();
            for (Path f : files) {
                String rel = root.relativize(f).toString();
                seenPaths.add(rel);
                try {
                    var outcome = ingest.ingestWikiFile(spaceId, rel, Files.newInputStream(f), by, sourceType, rootEnt.code);
                    if (outcome.skipped()) skipped[0]++;
                    else ok[0]++;
                } catch (Exception e) {
                    String msg = e.getMessage() == null ? "" : e.getMessage();
                    if (msg.contains("内容为空")) skipped[0]++;
                    else {
                        failed[0]++;
                        if (errors.size() < 10) errors.add(rel + ": " + abbreviate(msg));
                    }
                }
            }
        } catch (IOException e) {
            throw new ServiceException("读取 Wiki 目录失败：" + e.getMessage());
        }
        // 镜像清理：本次范围（wiki_sync/raw_sync）里磁盘已不存在的文档 → 删除向量与记录
        for (var d : documents.findBySpaceIdAndSourceType(spaceId, sourceType)) {
            if (d.wikiRootCode != null && !d.wikiRootCode.equals(rootEnt.code)) continue;
            if (d.wikiRootCode == null && !"personal".equals(rootEnt.code) && sourceType.equals("wiki_sync")) {
                // 历史无 root code 的文档仅由默认 personal 根清理
                continue;
            }
            if (!seenPaths.contains(d.fileName)) {
                ingest.deleteDocuments(java.util.List.of(d.id));
                removed[0]++;
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("spaceId", spaceId);
        out.put("rootCode", rootEnt.code);
        out.put("subdir", subdir);
        out.put("ingested", ok[0]);
        out.put("skipped", skipped[0]);
        out.put("failed", failed[0]);
        out.put("removed", removed[0]);
        out.put("errors", errors);
        out.put("syncedAt", java.time.Instant.now().toString());
        // 同步摘要固化到空间备注，页头/健康条随时可读
        spaces.findById(spaceId).ifPresent(s -> {
            s.remark = "syncedAt=" + out.get("syncedAt") + ";rootCode=" + rootEnt.code + ";subdir=" + subdir
                    + ";ingested=" + ok[0] + ";skipped=" + skipped[0] + ";failed=" + failed[0] + ";removed=" + removed[0];
            s.updateTime = java.time.Instant.now();
            spaces.save(s);
        });
        return R.ok(out);
    }

    /** 知识健康：索引规模 + 最近同步摘要（P1 健康条数据源） */
    @GetMapping("/wiki/health")
    public R<Map<String, Object>> wikiHealth(@RequestParam(required = false) String rootCode) {
        var login = SecurityUtils.getLoginUser();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        Long spaceId = wikiRoots.ensureSpace(rootEnt, login.getUsername());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("spaceId", spaceId);
        out.put("rootCode", rootEnt.code);
        out.put("rootName", rootEnt.name);
        out.put("completedDocs", documents.countBySpaceIdAndIngestStatus(spaceId, "completed"));
        out.put("failedDocs", documents.countBySpaceIdAndIngestStatus(spaceId, "failed"));
        out.put("totalChunks", documents.sumChunkCountBySpaceId(spaceId));
        var space = spaces.findById(spaceId).orElse(null);
        String remark = space == null ? null : space.remark;
        if (remark != null && remark.contains("syncedAt=")) {
            for (String part : remark.split(";")) {
                int i = part.indexOf('=');
                if (i > 0) out.put(part.substring(0, i).trim(), part.substring(i + 1).trim());
            }
        }
        return R.ok(out);
    }

    /** 黄金评测集（固定问题 + 期望文档，回归同步/模型变更用） */
    private static final List<Map<String, Object>> GOLDEN_SET = List.of(
            golden("我的个人 Wiki 覆盖哪些主题范围？", "CLAUDE.md", "index.md"),
            golden("Wiki 的目录结构和分类约定是什么？", "CLAUDE.md", "index.md"),
            golden("哪些页面曾入库失败需要恢复？", "CLAUDE.md", "index.md"),
            golden("磁盘 Wiki 和知识库检索索引的关系是什么？", "CLAUDE.md"),
            golden("待恢复清单里有哪些简放相关的页面？", "index.md", "CLAUDE.md"));

    private static Map<String, Object> golden(String question, String... expectPaths) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("question", question);
        m.put("expectPaths", List.of(expectPaths));
        return m;
    }

    /** 对「个人 Wiki」跑黄金评测集：检索命中期望文档即通过，输出逐条结果与汇总 */
    @PostMapping("/wiki/eval")
    public R<Map<String, Object>> wikiEval(@RequestBody(required = false) Map<String, Object> body) {
        var login = SecurityUtils.getLoginUser();
        String rootCode = body == null || body.get("rootCode") == null ? null
                : String.valueOf(body.get("rootCode")).trim();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        Long spaceId = wikiRoots.ensureSpace(rootEnt, login.getUsername());
        KbSpaceEntity space = spaces.findById(spaceId).orElse(null);
        int topK = space == null || space.topK == null || space.topK <= 0 ? 5 : space.topK;
        long start = System.currentTimeMillis();
        int hitCount = 0;
        int rankSum = 0;
        List<Map<String, Object>> cases = new ArrayList<>();
        for (Map<String, Object> g : GOLDEN_SET) {
            String question = String.valueOf(g.get("question"));
            @SuppressWarnings("unchecked")
            List<String> expectPaths = (List<String>) g.get("expectPaths");
            var hits = ingest.searchWiki(spaceId, question, topK);
            int firstRank = 0;
            String hitDoc = null;
            List<Map<String, Object>> hitDetails = new ArrayList<>();
            for (int i = 0; i < hits.size(); i++) {
                var d = hits.get(i);
                String fn = String.valueOf(d.getMetadata().getOrDefault("file_name", ""));
                Map<String, Object> hd = new LinkedHashMap<>();
                hd.put("rank", i + 1);
                hd.put("fileName", fn);
                hd.put("snippet", d.getText() == null ? "" : d.getText().substring(0, Math.min(60, d.getText().length())));
                hitDetails.add(hd);
                if (firstRank == 0 && expectPaths.contains(fn)) {
                    firstRank = i + 1;
                    hitDoc = fn;
                }
            }
            boolean hit = firstRank > 0;
            if (hit) {
                hitCount++;
                rankSum += firstRank;
            }
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("question", question);
            c.put("expectPaths", expectPaths);
            c.put("hit", hit);
            c.put("firstHitRank", firstRank);
            c.put("hitDoc", hitDoc);
            c.put("hits", hitDetails);
            cases.add(c);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("caseCount", GOLDEN_SET.size());
        out.put("hitCount", hitCount);
        out.put("hitRate", GOLDEN_SET.isEmpty() ? 0 : Math.round(hitCount * 1000.0 / GOLDEN_SET.size()) / 1000.0);
        out.put("avgFirstHitRank", hitCount == 0 ? 0 : Math.round(rankSum * 100.0 / hitCount) / 100.0);
        out.put("costMs", System.currentTimeMillis() - start);
        out.put("cases", cases);
        return R.ok(out);
    }

    /**
     * P2 对话沉淀草稿：把对话回答写入 outputs/queries/YYYY-MM-DD-<slug>.md。
     * outputs 不参与同步索引；是否 promote 进 wiki/ 由用户在 Obsidian 决定。
     */
    @PostMapping("/wiki/draft")
    public R<Map<String, Object>> wikiDraft(@RequestBody(required = false) Map<String, Object> body) {
        var loginUser = SecurityUtils.getLoginUser();
        String content = body == null || body.get("content") == null ? ""
                : String.valueOf(body.get("content"));
        String title = body == null || body.get("title") == null ? ""
                : String.valueOf(body.get("title")).trim();
        if (content.isBlank()) throw new ServiceException("内容不能为空");
        String rootCode = body == null || body.get("rootCode") == null ? null
                : String.valueOf(body.get("rootCode")).trim();
        Path root = wikiRoot(rootCode);
        Path dir = root.resolve("outputs").resolve("queries");
        try {
            Files.createDirectories(dir);
        } catch (IOException e) {
            throw new ServiceException("创建目录失败：" + e.getMessage());
        }
        String slug = slugOf(title.isBlank() ? content : title);
        String date = java.time.LocalDate.now().toString();
        Path file = uniqueFile(dir, date + "-" + slug + ".md");
        String header = "# " + (title.isBlank() ? firstLine(content) : title) + "\n\n"
                + "> 沉淀自工作台对话 · " + java.time.LocalDateTime.now()
                        .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) + "\n\n";
        try {
            Files.writeString(file, header + content.strip() + "\n", java.nio.charset.StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new ServiceException("写入草稿失败：" + e.getMessage());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", root.relativize(file).toString());
        out.put("rootCode", wikiRoots.require(rootCode).code);
        out.put("chars", content.length());
        return R.ok(out);
    }

    /**
     * P2 闪念提升：把闪念/笔记原文落进 raw/notes/YYYYMMDD-<slug>.md（原始素材区）。
     * raw 只读约定针对 AI；用户主动提升属人工写入。后续可对话编译进 wiki/ 或在 Obsidian 处理。
     */
    @PostMapping("/wiki/promote-flash")
    public R<Map<String, Object>> wikiPromoteFlash(@RequestBody(required = false) Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null || body.get("flashId") == null) throw new ServiceException("flashId 必填");
        long flashId;
        try {
            flashId = Long.parseLong(String.valueOf(body.get("flashId")));
        } catch (NumberFormatException e) {
            throw new ServiceException("flashId 不合法");
        }
        var note = flashNotes.findById(flashId).orElseThrow(() -> new ServiceException("闪念不存在"));
        String rootCode = body.get("rootCode") == null ? null : String.valueOf(body.get("rootCode")).trim();
        Path root = wikiRoot(rootCode);
        Path dir = root.resolve("raw").resolve("notes");
        try {
            Files.createDirectories(dir);
        } catch (IOException e) {
            throw new ServiceException("创建目录失败：" + e.getMessage());
        }
        String slug = slugOf(note.title == null || note.title.isBlank() ? note.content : note.title);
        String date = java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd"));
        Path file = uniqueFile(dir, date + "-" + slug + ".md");
        StringBuilder sb = new StringBuilder();
        if (note.title != null && !note.title.isBlank()) sb.append("# ").append(note.title.strip()).append("\n\n");
        sb.append("> 提升自闪念/笔记 #").append(note.id)
                .append(" · ").append(java.time.LocalDateTime.now()
                        .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"))).append("\n\n");
        sb.append(note.content == null ? "" : note.content.strip()).append("\n");
        try {
            Files.writeString(file, sb.toString(), java.nio.charset.StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new ServiceException("写入失败：" + e.getMessage());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", root.relativize(file).toString());
        out.put("rootCode", wikiRoots.require(rootCode).code);
        out.put("flashId", note.id);
        return R.ok(out);
    }

    /** slug：中文保留，去路径非法字符，限 24 字 */
    private static String slugOf(String text) {
        String base = text.strip().replaceAll("(?m)^#{1,6}\\s*", "").split("\\n")[0];
        String slug = base.replaceAll("[\\\\/:*?\"<>|\\s#`。，,！!？?；;：:、（）()【】「」『』]", "-").replaceAll("-{2,}", "-");
        slug = slug.replaceAll("^-+|-+$", "");
        if (slug.isBlank()) slug = "untitled";
        return slug.length() > 24 ? slug.substring(0, 24) : slug;
    }

    private static String firstLine(String text) {
        String line = text.strip().split("\\n")[0].replaceAll("(?m)^#{1,6}\\s*", "").strip();
        return line.length() > 40 ? line.substring(0, 40) : line;
    }

    /** 同名文件自动加序号 -2、-3…（永不覆盖已有草稿） */
    private static Path uniqueFile(Path dir, String fileName) {
        Path f = dir.resolve(fileName);
        if (!Files.exists(f)) return f;
        String name = fileName;
        String ext = "";
        int dot = fileName.lastIndexOf('.');
        if (dot > 0) {
            name = fileName.substring(0, dot);
            ext = fileName.substring(dot);
        }
        for (int i = 2; ; i++) {
            Path candidate = dir.resolve(name + "-" + i + ext);
            if (!Files.exists(candidate)) return candidate;
        }
    }

    /** main 同步时排除的辅助目录名（raw 原文 / 日志 / 反馈 / 问答沉淀） */
    private static final List<String> AUX_DIRS = List.of("raw", "log", "audit", "outputs");

    private boolean underAuxDir(Path root, Path file) {
        for (Path part : root.relativize(file.getParent())) {
            if (AUX_DIRS.contains(part.toString())) return true;
        }
        return false;
    }

    private Path wikiRoot(String rootCode) {
        return wikiRoots.requirePath(wikiRoots.require(rootCode));
    }

    private Path safeResolve(Path root, String rel) {
        String r = rel == null ? "" : rel.trim();
        while (r.startsWith("/")) r = r.substring(1);
        Path p = root.resolve(r).normalize();
        if (!p.startsWith(root)) {
            throw new ServiceException("路径越界");
        }
        return p;
    }

    private static String abbreviate(String s) {
        if (s == null) return "";
        return s.length() > 120 ? s.substring(0, 120) + "…" : s;
    }
}
