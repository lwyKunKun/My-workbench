package com.workbench.api.life;

import com.workbench.api.admin.SecurityUtils;
import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 阅读书架（数据库 pw_book 为唯一真源）：Sa-Token 登录态访问。
 */
@RestController
@RequestMapping("/life/reading")
public class ReadingController {

    private final ReadingService service;

    public ReadingController(ReadingService service) {
        this.service = service;
    }

    @GetMapping("/books")
    public R<List<BookVo>> list() {
        SecurityUtils.getLoginUser();
        return R.ok(service.list());
    }

    @PostMapping("/books")
    public R<BookVo> create(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.create(body == null ? Map.of() : body));
    }

    @PutMapping("/books/{id}")
    public R<BookVo> update(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.update(id, body == null ? Map.of() : body));
    }

    @PutMapping("/books/{id}/progress")
    public R<BookVo> updateProgress(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(service.updateProgress(id, body == null ? Map.of() : body));
    }

    @DeleteMapping("/books/{id}")
    public R<Void> delete(@PathVariable Integer id) {
        SecurityUtils.getLoginUser();
        service.delete(id);
        return R.ok();
    }

    /** 从 Obsidian 书籍目录只读幂等导入（已存在的 source_path 跳过不覆盖） */
    @PostMapping("/import-obsidian")
    public R<Map<String, Object>> importObsidian() {
        SecurityUtils.getLoginUser();
        return R.ok(service.importFromObsidian());
    }
}
