package com.workbench.api.admin;

import com.workbench.api.kb.KbIngestService;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import org.springframework.beans.factory.annotation.Value;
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
 * 个人 Wiki 目录浏览 + ingest 到固定 kb_space。
 * 阅读书架见 ReadingController；物业费见 OSS + property-fees 页。
 */
@RestController
@RequestMapping("/life")
public class LifeWorkspaceController {

    private static final String WIKI_SPACE_NAME = "个人 Wiki";

    private final KbIngestService ingest;
    private final KbSpaceJpa spaces;
    private final String wikiRootConfig;

    public LifeWorkspaceController(KbIngestService ingest, KbSpaceJpa spaces,
                                   @Value("${workbench.wiki-root:}") String wikiRootConfig) {
        this.ingest = ingest;
        this.spaces = spaces;
        this.wikiRootConfig = wikiRootConfig == null ? "" : wikiRootConfig.trim();
    }

    public record FsEntry(String name, String relPath, boolean dir, long size, long modifiedAt) {
    }

    @GetMapping("/wiki/list")
    public R<List<FsEntry>> wikiList(@RequestParam(required = false, defaultValue = "") String dir) {
        SecurityUtils.getLoginUser();
        Path root = wikiRoot();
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
    public org.springframework.http.ResponseEntity<byte[]> wikiRaw(@RequestParam String path) {
        SecurityUtils.getLoginUser();
        Path root = wikiRoot();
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
        String subdir = body == null || body.get("subdir") == null ? "wiki"
                : String.valueOf(body.get("subdir")).trim();
        if (!List.of("wiki", "raw", "kb").contains(subdir)) {
            throw new ServiceException("subdir 只能是 wiki / raw / kb");
        }
        Long spaceId = ensureWikiSpace(by);
        Path root = wikiRoot().resolve(subdir).normalize();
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

    private Long ensureWikiSpace(String by) {
        for (KbSpaceEntity s : spaces.findAllByOrderByIdAsc()) {
            if (WIKI_SPACE_NAME.equals(s.name)) {
                if (!"0".equals(s.status)) {
                    throw new ServiceException("空间「" + WIKI_SPACE_NAME + "」已停用，请先在知识库启用");
                }
                return s.id;
            }
        }
        KbSpaceEntity s = new KbSpaceEntity();
        s.name = WIKI_SPACE_NAME;
        s.description = "个人 Wiki 编译产物入库，工作台问答可检索";
        s.status = "0";
        s.createBy = by;
        s.createTime = java.time.Instant.now();
        return spaces.save(s).id;
    }

    private Path wikiRoot() {
        if (wikiRootConfig.isBlank()) {
            throw new ServiceException("未配置 workbench.wiki-root，无法浏览个人 Wiki");
        }
        String pr = wikiRootConfig;
        if (pr.startsWith("~")) {
            pr = System.getProperty("user.home") + pr.substring(1);
        }
        Path root = Path.of(pr).normalize();
        if (!Files.isDirectory(root)) {
            throw new ServiceException("Wiki 根目录不存在：" + root);
        }
        return root;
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
