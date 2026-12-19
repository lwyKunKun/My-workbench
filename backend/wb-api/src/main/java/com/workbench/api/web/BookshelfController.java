package com.workbench.api.web;

import com.workbench.application.bookshelf.BookshelfService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 书架 API（阅读场景）：列表 + 更新进度。 */
@RestController
public class BookshelfController {

    private final BookshelfService shelf;

    public BookshelfController(BookshelfService shelf) {
        this.shelf = shelf;
    }

    @GetMapping("/api/books")
    public Map<String, Object> list() {
        return shelf.list();
    }

    /** 加一本（建书条目，文件名 = 书名.md）。 */
    @PostMapping("/api/books")
    public BookshelfService.Book create(@RequestBody Map<String, Object> body) {
        return shelf.create(
                (String) body.get("title"),
                (String) body.get("author"),
                body.get("totalPage") == null ? 0 : ((Number) body.get("totalPage")).intValue(),
                (String) body.get("status"),
                (String) body.get("cover"));
    }

    /** 书正文（继续阅读）。 */
    @GetMapping("/api/books/{path}/content")
    public Map<String, Object> content(@PathVariable String path) {
        return shelf.readContent(path);
    }

    /** 更新阅读进度（path 相对书籍目录）。 */
    @PostMapping("/api/books/{path}/progress")
    public BookshelfService.Book progress(@PathVariable String path,
                                          @RequestBody Map<String, Object> body) {
        int page = ((Number) body.getOrDefault("currentPage", 0)).intValue();
        return shelf.updateProgress(path, page);
    }
}
