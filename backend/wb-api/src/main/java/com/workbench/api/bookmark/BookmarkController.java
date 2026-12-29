package com.workbench.api.bookmark;

import com.workbench.api.admin.SecurityUtils;
import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/**
 * 网页收藏（PostgreSQL pw_bookmark 为唯一真源）：Sa-Token 登录态访问。
 */
@RestController
@RequestMapping("/bookmark")
public class BookmarkController {

    private final BookmarkService service;
    private final BookmarkAiService aiService;

    public BookmarkController(BookmarkService service, BookmarkAiService aiService) {
        this.service = service;
        this.aiService = aiService;
    }

    @GetMapping("/categories")
    public R<List<BookmarkCategoryVo>> listCategories() {
        SecurityUtils.getLoginUser();
        return R.ok(service.listCategories());
    }

    @PostMapping("/categories")
    public R<BookmarkCategoryVo> createCategory(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.createCategory(body == null ? Map.of() : body));
    }

    @PutMapping("/categories/{id}")
    public R<BookmarkCategoryVo> updateCategory(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.updateCategory(id, body == null ? Map.of() : body));
    }

    @DeleteMapping("/categories/{id}")
    public R<Map<String, Object>> deleteCategory(@PathVariable Integer id) {
        SecurityUtils.getLoginUser();
        return R.ok(service.deleteCategory(id));
    }

    @GetMapping("/list")
    public R<List<BookmarkVo>> list() {
        SecurityUtils.getLoginUser();
        return R.ok(service.list());
    }

    @PostMapping
    public R<BookmarkVo> create(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.create(body == null ? Map.of() : body));
    }

    @PutMapping("/{id}")
    public R<BookmarkVo> update(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.update(id, body == null ? Map.of() : body));
    }

    @PutMapping("/{id}/pin")
    public R<BookmarkVo> togglePin(@PathVariable Integer id, @RequestBody(required = false) Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.togglePin(id, body == null ? Map.of() : body));
    }

    @PostMapping("/{id}/open")
    public R<BookmarkVo> reportOpen(@PathVariable Integer id) {
        SecurityUtils.getLoginUser();
        return R.ok(service.reportOpen(id));
    }

    @DeleteMapping("/{id}")
    public R<Void> delete(@PathVariable Integer id) {
        SecurityUtils.getLoginUser();
        service.delete(id);
        return R.ok();
    }

    /** 自动抓取网页标题/描述/图标（抓取失败返回 fetchOk=false 与提示，不报错打断操作） */
    @PostMapping("/preview")
    public R<BookmarkPreviewVo> preview(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.preview(body == null ? Map.of() : body));
    }

    /** AI 生成推荐分类与标签，并将外文标题/简介翻译为中文（不写库，返回建议供确认） */
    @PostMapping("/ai-suggest")
    public R<BookmarkAiSuggestVo> aiSuggest(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(aiService.suggest(body == null ? Map.of() : body));
    }

    /** AI 批量整理存量收藏：补全未分类、缺标签并翻译外文标题（每批最多 50 条，只补空白不覆盖手填内容） */
    @PostMapping("/ai-batch-organize")
    public R<Map<String, Object>> aiBatchOrganize(@RequestBody(required = false) Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(aiService.batchOrganize(body == null ? Map.of() : body));
    }

    /** 导入浏览器导出的书签 HTML 文件（按 URL 幂等去重） */
    @PostMapping("/import-html")
    public R<Map<String, Object>> importHtml(@RequestParam("file") MultipartFile file) {
        SecurityUtils.getLoginUser();
        return R.ok(service.importHtml(file));
    }
}
