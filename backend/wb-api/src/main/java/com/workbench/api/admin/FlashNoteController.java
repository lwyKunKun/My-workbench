package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import com.workbench.infra.m4.FlashNoteJpa;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 闪念/笔记（对齐 personal-work /flash/note）。 */
@RestController
@RequestMapping("/flash/note")
public class FlashNoteController {

    private final FlashNoteService notes;
    private final FlashNoteJpa noteRepo;

    public FlashNoteController(FlashNoteService notes, FlashNoteJpa noteRepo) {
        this.notes = notes;
        this.noteRepo = noteRepo;
    }

    @GetMapping("/options")
    public R<List<Map<String, Object>>> options(@RequestParam(required = false) String keyword,
                                                @RequestParam(required = false, defaultValue = "20") int limit) {
        SecurityUtils.getLoginUser();
        var page = noteRepo.search("NOTE", keyword == null ? "" : keyword.trim(), null, null,
                PageRequest.of(0, Math.min(Math.max(limit, 1), 100)));
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        for (FlashNoteEntity n : page.getContent()) {
            String plain = n.content == null ? "" : n.content.replace("#", "").replace("*", "").replace("`", "").replace(">", "").replaceAll("\\s+", " ").trim();
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", n.id);
            m.put("title", n.title != null && !n.title.isBlank() ? n.title : (plain.isEmpty() ? "未命名笔记" : plain.substring(0, Math.min(24, plain.length()))));
            m.put("updateTime", n.updateTime);
            m.put("excerpt", plain.substring(0, Math.min(60, plain.length())));
            m.put("tags", n.tags);
            out.add(m);
        }
        return R.ok(out);
    }

    @Log(title = "链接预览", businessType = "OTHER")
    @PostMapping("/link-preview")
    public R<Map<String, Object>> linkPreview(@RequestParam String url) {
        SecurityUtils.getLoginUser();
        String u = url == null ? "" : url.trim();
        if (!u.startsWith("http://") && !u.startsWith("https://")) throw new ServiceException("仅支持 http/https 链接");
        String title = "";
        String desc = "";
        try {
            var client = java.net.http.HttpClient.newBuilder()
                    .connectTimeout(java.time.Duration.ofSeconds(5))
                    .followRedirects(java.net.http.HttpClient.Redirect.NORMAL).build();
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(u))
                    .timeout(java.time.Duration.ofSeconds(6))
                    .header("User-Agent", "Mozilla/5.0 (compatible; WorkbenchBot/1.0)")
                    .GET().build();
            var resp = client.send(req, java.net.http.HttpResponse.BodyHandlers.ofInputStream());
            if (resp.statusCode() >= 200 && resp.statusCode() < 400) {
                StringBuilder sb = new StringBuilder();
                try (var in = resp.body()) {
                    byte[] buf = new byte[8192];
                    int n;
                    int total = 0;
                    while ((n = in.read(buf)) > 0 && total < 300000) {
                        sb.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8));
                        total += n;
                    }
                }
                String html = sb.toString();
                title = matchFirst(html, "(?is)<title[^>]*>(.*?)</title>");
                desc = matchMeta(html, "description");
                if (desc.isEmpty()) desc = matchMeta(html, "og:description");
                String ogTitle = matchMeta(html, "og:title");
                if (!ogTitle.isEmpty()) title = ogTitle;
            }
        } catch (Exception e) {
            throw new ServiceException("抓取网页标题失败：" + e.getMessage());
        }
        if (title.isEmpty()) title = java.net.URI.create(u).getHost();
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("url", u);
        m.put("title", title.trim());
        m.put("description", desc.trim());
        return R.ok(m);
    }

    private static String matchFirst(String html, String regex) {
        var m = java.util.regex.Pattern.compile(regex).matcher(html);
        return m.find() ? m.group(1).replaceAll("\\s+", " ").trim() : "";
    }

    private static String matchMeta(String html, String key) {
        var m = java.util.regex.Pattern.compile("(?is)<meta\\s+[^>]*>").matcher(html);
        while (m.find()) {
            String tag = m.group();
            if (tag.toLowerCase().contains("name=\"" + key.toLowerCase() + "\"") || tag.toLowerCase().contains("name='" + key.toLowerCase() + "'")
                    || tag.toLowerCase().contains("property=\"" + key.toLowerCase() + "\"") || tag.toLowerCase().contains("property='" + key.toLowerCase() + "'")) {
                String c = matchFirst(tag, "(?is)content=[\"\'](.*?)[\"\']");
                if (!c.isEmpty()) return c;
            }
        }
        return "";
    }

    @Log(title = "笔记同步知识库", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/resync")
    public R<Void> resync(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        notes.get(id);
        return R.ok();
    }

    @GetMapping("/list")
    public TableDataInfo<FlashNoteEntity> list(
            @RequestParam(required = false) String noteType,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String pinned,
            @RequestParam(required = false) String tag,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "20") int pageSize) {
        SecurityUtils.getLoginUser();
        return notes.page(noteType, keyword, pinned, tag, pageNum, pageSize);
    }

    @GetMapping("/{id:\\d+}")
    public R<FlashNoteEntity> get(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.get(id));
    }

    @Log(title = "闪念笔记", businessType = "INSERT")
    @PostMapping
    public R<FlashNoteEntity> add(@RequestBody FlashNoteEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(notes.add(body));
    }

    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping
    public R<FlashNoteEntity> edit(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(notes.update(body));
    }

    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping("/{id:\\d+}/pin")
    public R<Void> pin(@PathVariable Long id, @RequestParam(required = false) String pinned) {
        SecurityUtils.getLoginUser();
        notes.setPinned(id, pinned);
        return R.ok();
    }

    /** 闪念 → 笔记 */
    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping("/{id:\\d+}/convert")
    public R<FlashNoteEntity> convert(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.convert(id));
    }

    @Log(title = "闪念笔记", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        notes.removeIds(ids);
        return R.ok();
    }

    /** AI 合并多条闪念为一篇笔记 */
    @Log(title = "闪念合并", businessType = "INSERT")
    @PostMapping("/merge")
    public R<Map<String, String>> merge(@RequestBody Map<String, List<Long>> body) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.mergeDraft(body.get("ids")));
    }

    /** AI 整理单篇 */
    @Log(title = "笔记整理", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/organize")
    public R<Map<String, String>> organize(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.organizeDraft(id));
    }

    @GetMapping("/tags")
    public R<List<Map<String, Object>>> tags() {
        SecurityUtils.getLoginUser();
        return R.ok(notes.tagSummary());
    }

    /** 批量解析双链目标标题与存在状态 */
    @GetMapping("/refs")
    public R<List<Map<String, Object>>> refs(@RequestParam(required = false) String ids,
                                             @RequestParam(required = false) Long id) {
        SecurityUtils.getLoginUser();
        java.util.LinkedHashSet<Long> set = new java.util.LinkedHashSet<>();
        if (ids != null && !ids.isBlank()) {
            for (String s : ids.split(",")) {
                s = s.trim();
                if (!s.isEmpty()) set.add(Long.parseLong(s));
            }
        }
        if (id != null) set.add(id);
        return R.ok(notes.refStatuses(new java.util.ArrayList<>(set)));
    }
}
