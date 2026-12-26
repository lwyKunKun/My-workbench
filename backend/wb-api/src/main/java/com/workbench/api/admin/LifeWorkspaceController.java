package com.workbench.api.admin;

import com.workbench.application.bookshelf.BookshelfService;
import com.workbench.application.projectfs.ProjectFsService;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.api.kb.KbIngestService;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * 工作台「生活 / 知识」BFF（Sa-Token 登录）：
 * 物业费档案（wuyefei project_root 浏览）、阅读书架（reading project_root 书条目）、
 * 个人 Wiki（llmwiki project_root 浏览 + wiki 目录 ingest 到固定 kb_space）。
 * 只做场景既有能力的 admin 视角封装，不另起文件真源。
 */
@RestController
@RequestMapping("/life")
public class LifeWorkspaceController {

    private static final String SCENE_PROPERTY = "wuyefei";
    private static final String SCENE_WIKI = "llmwiki";
    private static final String WIKI_SPACE_NAME = "个人 Wiki";

    private final ProjectFsService fs;
    private final BookshelfService shelf;
    private final KbIngestService ingest;
    private final KbSpaceJpa spaces;
    private final com.workbench.domain.scene.SceneRepository sceneLookup;

    public LifeWorkspaceController(ProjectFsService fs, BookshelfService shelf,
                                   KbIngestService ingest, KbSpaceJpa spaces,
                                   com.workbench.domain.scene.SceneRepository sceneLookup) {
        this.fs = fs;
        this.shelf = shelf;
        this.ingest = ingest;
        this.spaces = spaces;
        this.sceneLookup = sceneLookup;
    }

    // ---------- 物业费档案 ----------

    @GetMapping("/property-fees/list")
    public R<List<ProjectFsService.Entry>> propertyList(@RequestParam(required = false, defaultValue = "") String dir) {
        SecurityUtils.getLoginUser();
        return R.ok(fs.list(SCENE_PROPERTY, dir == null ? "" : dir));
    }

    @GetMapping("/property-fees/raw")
    public org.springframework.http.ResponseEntity<byte[]> propertyRaw(@RequestParam String path) {
        SecurityUtils.getLoginUser();
        ProjectFsService.FileBody body = fs.raw(SCENE_PROPERTY, path);
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Type", body.contentType() == null ? "application/octet-stream" : body.contentType())
                .body(body.bytes());
    }

    // ---------- 阅读 ----------

    @GetMapping("/reading/books")
    public R<Map<String, Object>> readingBooks() {
        SecurityUtils.getLoginUser();
        return R.ok(shelf.list());
    }

    @GetMapping("/reading/content")
    public R<Map<String, Object>> readingContent(@RequestParam String path) {
        SecurityUtils.getLoginUser();
        return R.ok(shelf.readContent(path));
    }

    @PutMapping("/reading/progress")
    public R<BookshelfService.Book> readingProgress(@RequestBody Map<String, Object> bodyMap) {
        SecurityUtils.getLoginUser();
        String path = String.valueOf(bodyMap.get("path"));
        int currentPage;
        try {
            currentPage = Integer.parseInt(String.valueOf(bodyMap.get("currentPage")));
        } catch (Exception e) {
            throw new ServiceException("currentPage 必须是数字");
        }
        return R.ok(shelf.updateProgress(path, currentPage));
    }

    // ---------- 个人 Wiki ----------

    @GetMapping("/wiki/list")
    public R<List<ProjectFsService.Entry>> wikiList(@RequestParam(required = false, defaultValue = "") String dir) {
        SecurityUtils.getLoginUser();
        return R.ok(fs.list(SCENE_WIKI, dir == null ? "" : dir));
    }

    @GetMapping("/wiki/raw")
    public org.springframework.http.ResponseEntity<byte[]> wikiRaw(@RequestParam String path) {
        SecurityUtils.getLoginUser();
        ProjectFsService.FileBody body = fs.raw(SCENE_WIKI, path);
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Type", body.contentType() == null ? "application/octet-stream" : body.contentType())
                .body(body.bytes());
    }

    /**
     * 把 wiki 目录下的 .md 文本入库到固定「个人 Wiki」知识库空间（按内容 hash 幂等覆盖）。
     * body = {subdir: "wiki"|"raw"|"kb"，默认 "wiki"}；返回入库/跳过统计。
     */
    @PostMapping("/wiki/ingest")
    public R<Map<String, Object>> wikiIngest(@RequestBody(required = false) Map<String, Object> body) {
        var loginUser = SecurityUtils.getLoginUser();
        String by = loginUser.getUsername();
        String subdir = body == null || body.get("subdir") == null ? "wiki"
                : String.valueOf(body.get("subdir")).trim();
        if (!List.of("wiki", "raw", "kb").contains(subdir)) {
            throw new ServiceException("subdir 只能是 wiki / raw / kb");
        }
        Long spaceId = ensureWikiSpace(by);
        Path root = wikiKbRoot().resolve(subdir).normalize();
        if (!Files.isDirectory(root)) {
            throw new ServiceException("Wiki 目录不存在：" + root.getFileName());
        }
        int ok = 0, failed = 0, skipped = 0;
        List<String> errors = new ArrayList<>();
        try (Stream<Path> stream = Files.walk(root)) {
            List<Path> files = stream.filter(Files::isRegularFile)
                    .filter(p -> {
                        String n = p.getFileName().toString().toLowerCase();
                        return n.endsWith(".md") || n.endsWith(".txt");
                    })
                    .toList();
            for (Path f : files) {
                String rel = root.relativize(f).toString();
                try {
                    ingest.ingestUpload(spaceId, rel, Files.newInputStream(f), by);
                    ok++;
                } catch (Exception e) {
                    // 空文件等跳过不算失败
                    String msg = e.getMessage() == null ? "" : e.getMessage();
                    if (msg.contains("内容为空")) skipped++;
                    else {
                        failed++;
                        if (errors.size() < 10) errors.add(rel + ": " + abbreviate(msg));
                    }
                }
            }
        } catch (IOException e) {
            throw new ServiceException("读取 Wiki 目录失败：" + e.getMessage());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("spaceId", spaceId);
        out.put("subdir", subdir);
        out.put("ingested", ok);
        out.put("skipped", skipped);
        out.put("failed", failed);
        out.put("errors", errors);
        return R.ok(out);
    }

    /** 固定「个人 Wiki」空间（不存在则创建，status=0 启用） */
    private Long ensureWikiSpace(String by) {
        for (KbSpaceEntity s : spaces.findAllByOrderByIdAsc()) {
            if (WIKI_SPACE_NAME.equals(s.name)) {
                if (!"0".equals(s.status)) throw new ServiceException("空间「" + WIKI_SPACE_NAME + "」已停用，请先在知识库启用");
                return s.id;
            }
        }
        KbSpaceEntity s = new KbSpaceEntity();
        s.name = WIKI_SPACE_NAME;
        s.description = "LLM-wiki 编译产物（wiki/raw 目录入库），工作台问答可检索";
        s.status = "0";
        s.createBy = by;
        s.createTime = java.time.Instant.now();
        return spaces.save(s).id;
    }

    private Path wikiKbRoot() {
        var scene = sceneLookup.findById(SCENE_WIKI).orElse(null);
        String pr = scene == null ? null : scene.projectRoot();
        if (pr == null || pr.isBlank()) throw new ServiceException("llmwiki 场景未绑定项目目录");
        return Path.of(pr.startsWith("~") ? System.getProperty("user.home") + pr.substring(1) : pr);
    }

    private static String abbreviate(String s) {
        if (s == null) return "";
        return s.length() > 120 ? s.substring(0, 120) + "…" : s;
    }
}
