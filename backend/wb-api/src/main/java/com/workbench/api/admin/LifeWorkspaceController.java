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
    private final WikiPageService wikiPages;

    public LifeWorkspaceController(KbIngestService ingest, com.workbench.infra.kb.KbDocumentJpa documents,
                                   com.workbench.infra.m4.FlashNoteJpa flashNotes,
                                   KbSpaceJpa spaces, WikiRootService wikiRoots, WikiPageService wikiPages) {
        this.ingest = ingest;
        this.documents = documents;
        this.flashNotes = flashNotes;
        this.spaces = spaces;
        this.wikiRoots = wikiRoots;
        this.wikiPages = wikiPages;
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
    public R<List<WikiPageService.FsEntry>> wikiList(@RequestParam(required = false, defaultValue = "") String dir,
                                     @RequestParam(required = false) String rootCode) {
        SecurityUtils.getLoginUser();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        wikiPages.ensureSeed(rootEnt.code, SecurityUtils.getLoginUser().getUsername());
        return R.ok(wikiPages.listTree(rootEnt.code, dir));
    }

    @GetMapping("/wiki/raw")
    public org.springframework.http.ResponseEntity<byte[]> wikiRaw(@RequestParam String path,
                                                                    @RequestParam(required = false) String rootCode) {
        SecurityUtils.getLoginUser();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        String content = wikiPages.readContentOrNull(rootEnt.code, path);
        if (content == null) {
            throw new ServiceException("文件不存在：" + path);
        }
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Type", "text/plain; charset=utf-8")
                .body(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    /** 删除 Wiki 页面（管理/纠错用；同步后索引会一并清理） */
    @DeleteMapping("/wiki/page")
    public R<Void> wikiPageDelete(@RequestParam String rootCode, @RequestParam String path) {
        SecurityUtils.getLoginUser();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        wikiPages.delete(rootEnt.code, path);
        return R.ok();
    }

    /** 外部 Agent（如 Claude Code）写入 Wiki 页面：白名单/冲突语义与对话工具一致 */
    @PostMapping("/wiki/page")
    public R<Map<String, Object>> wikiPageWrite(@RequestBody Map<String, Object> body) {
        var login = SecurityUtils.getLoginUser();
        String by = "agent:" + login.getUsername();
        String rootCode = strField(body, "rootCode");
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        String path = strField(body, "path");
        String content = body.get("content") == null ? "" : String.valueOf(body.get("content"));
        String source = body.get("source") == null ? "compile" : String.valueOf(body.get("source")).trim();
        boolean override = Boolean.TRUE.equals(body.get("override"));
        var outcome = wikiPages.write(rootEnt.code, path, content, source, by, override);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", outcome.page().path);
        out.put("skipped", outcome.skipped());
        out.put("rootCode", rootEnt.code);
        out.put("chars", content.length());
        return R.ok(out);
    }

    /** 外部 Agent 移动页面（audit 归档） */
    @PostMapping("/wiki/page/move")
    public R<Void> wikiPageMove(@RequestBody Map<String, Object> body) {
        var login = SecurityUtils.getLoginUser();
        String by = "agent:" + login.getUsername();
        String rootCode = strField(body, "rootCode");
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        wikiPages.move(rootEnt.code, strField(body, "from"), strField(body, "to"), by);
        return R.ok();
    }

    private static String strField(Map<String, Object> body, String key) {
        Object v = body == null ? null : body.get(key);
        return v == null ? null : String.valueOf(v).trim();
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
        // 页面真源在数据库 pw_wiki_page：main=知识树（排除 raw/log/audit/outputs），raw=仅素材区
        var pageList = wikiPages.pagesForSync(rootEnt.code, subdir);
        String sourceType = "raw".equals(subdir) ? "raw_sync" : "wiki_sync";
        final int[] ok = {0}, failed = {0}, skipped = {0}, removed = {0};
        List<String> errors = new java.util.concurrent.CopyOnWriteArrayList<>();
        java.util.Set<String> seenPaths = new java.util.HashSet<>();
        for (var pg : pageList) {
            String rel = pg.path;
            seenPaths.add(rel);
            try {
                var outcome = ingest.ingestWikiText(spaceId, rel, pg.content, by, sourceType, rootEnt.code);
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
        // 镜像清理：本根范围内数据库已删除的文档 → 删除向量与记录
        for (var d : documents.findBySpaceIdAndSourceType(spaceId, sourceType)) {
            if (d.wikiRootCode != null && !d.wikiRootCode.equals(rootEnt.code)) continue;
            if (d.wikiRootCode == null && !"personal".equals(rootEnt.code) && sourceType.equals("wiki_sync")) {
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
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        String slug = slugOf(title.isBlank() ? content : title);
        String date = java.time.LocalDate.now().toString();
        String path = wikiPages.uniquePath(rootEnt.code,
                "outputs/queries/" + date + "-" + slug + ".md");
        String header = "# " + (title.isBlank() ? firstLine(content) : title) + "\n\n"
                + "> 沉淀自工作台对话 · " + java.time.LocalDateTime.now()
                        .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) + "\n\n";
        wikiPages.write(rootEnt.code, path, header + content.strip() + "\n", "draft",
                loginUser.getUsername(), true);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", path);
        out.put("rootCode", rootEnt.code);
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
        String by = SecurityUtils.getLoginUser().getUsername();
        var note = flashNotes.findById(flashId).orElseThrow(() -> new ServiceException("闪念不存在"));
        String rootCode = body.get("rootCode") == null ? null : String.valueOf(body.get("rootCode")).trim();
        WikiRootEntity rootEnt = wikiRoots.require(rootCode);
        String slug = slugOf(note.title == null || note.title.isBlank() ? note.content : note.title);
        String date = java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd"));
        String path = wikiPages.uniquePath(rootEnt.code, "raw/notes/" + date + "-" + slug + ".md");
        StringBuilder sb = new StringBuilder();
        if (note.title != null && !note.title.isBlank()) sb.append("# ").append(note.title.strip()).append("\n\n");
        sb.append("> 提升自闪念/笔记 #").append(note.id)
                .append(" · ").append(java.time.LocalDateTime.now()
                        .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"))).append("\n\n");
        sb.append(note.content == null ? "" : note.content.strip()).append("\n");
        wikiPages.write(rootEnt.code, path, sb.toString(), "promote", by, true);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", path);
        out.put("rootCode", rootEnt.code);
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

    /** main 同步时排除的辅助目录名（raw 原文 / 日志 / 反馈 / 问答沉淀） */
    private static final List<String> AUX_DIRS = List.of("raw", "log", "audit", "outputs");

    private boolean underAuxDir(Path root, Path file) {
        for (Path part : root.relativize(file.getParent())) {
            if (AUX_DIRS.contains(part.toString())) return true;
        }
        return false;
    }

    private static String abbreviate(String s) {
        if (s == null) return "";
        return s.length() > 120 ? s.substring(0, 120) + "…" : s;
    }
}
