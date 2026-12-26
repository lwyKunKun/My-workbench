package com.workbench.application.bookshelf;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * 书架（阅读场景）—— 数据是书条目目录下的书条目 md，
 * frontmatter 标量字段：title / author / status（在读·想读·已读完）/ totalPage / currentPage /
 * startDate / endDate / cover。只读展示 + 更新进度（写回 frontmatter 的 currentPage）。
 *
 * 真源优先级：reading 场景绑定的 project_root（Obsidian 书架）> workbench.books-dir 配置。
 */
@Service
public class BookshelfService {

    /** 书条目（一个 md 一本）。 */
    public record Book(String path, String title, String author, String status,
                       int totalPage, int currentPage, String startDate, String cover) {
        public int percent() {
            return totalPage <= 0 ? 0 : Math.min(100, Math.round(currentPage * 100f / totalPage));
        }
    }

    private static final Pattern PAGE_LINE = Pattern.compile("(?m)^currentPage:\\s*(\\d+)\\s*$");

    private final Path dir;
    private final com.workbench.domain.scene.SceneRepository scenes;

    public BookshelfService(@Value("${workbench.books-dir}") String booksDir,
                            com.workbench.domain.scene.SceneRepository scenes) {
        this.scenes = scenes;
        Path configured = Path.of(expandHome(booksDir));
        Path resolved = configured;
        try {
            var reading = scenes.findById("reading");
            if (reading.isPresent() && reading.get().projectRoot() != null
                    && !reading.get().projectRoot().isBlank()) {
                resolved = Path.of(expandHome(reading.get().projectRoot()));
            }
        } catch (Exception ignored) {
            // 场景表不可用时回退配置目录
        }
        this.dir = resolved;
    }

    private static String expandHome(String p) {
        return p != null && p.startsWith("~")
                ? System.getProperty("user.home") + p.substring(1) : p;
    }

    /** 全部书籍按状态分组（在读 / 想读 / 已读完 / 其它）+ 计数。 */
    public Map<String, Object> list() {
        List<Book> books = readBooks();
        Map<String, List<Book>> groups = new LinkedHashMap<>();
        groups.put("reading", new ArrayList<>());
        groups.put("want", new ArrayList<>());
        groups.put("done", new ArrayList<>());
        groups.put("other", new ArrayList<>());
        for (Book b : books) {
            switch (b.status()) {
                case "在读" -> groups.get("reading").add(b);
                case "想读" -> groups.get("want").add(b);
                case "已读完" -> groups.get("done").add(b);
                default -> groups.get("other").add(b);
            }
        }
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("total", books.size());
        counts.put("reading", groups.get("reading").size());
        counts.put("want", groups.get("want").size());
        counts.put("done", groups.get("done").size());

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("counts", counts);
        m.put("groups", groups);
        return m;
    }

    /** 更新阅读进度：把书条目 frontmatter 的 currentPage 写回。 */
    public Book updateProgress(String relPath, int currentPage) {
        Path file = dir.resolve(relPath).normalize();
        if (!file.startsWith(dir) || !Files.isRegularFile(file)) {
            throw new IllegalArgumentException("书条目不存在: " + relPath);
        }
        try {
            String text = Files.readString(file, StandardCharsets.UTF_8);
            String updated = PAGE_LINE.matcher(text)
                    .replaceFirst("currentPage: " + Math.max(0, currentPage));
            Files.writeString(file, updated, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("进度写回失败: " + e.getMessage(), e);
        }
        return toBook(relPath, readFile(file));
    }

    /** 加一本：按旧系统模板建书条目（文件名 = 书名.md，重名拒绝）。 */
    public Book create(String title, String author, int totalPage, String status, String cover) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("书名必填");
        }
        String safeTitle = title.trim().replaceAll("[/\\\\:*?\"<>|]", "-");
        Path file = dir.resolve(safeTitle + ".md").normalize();
        if (!file.startsWith(dir)) {
            throw new IllegalArgumentException("路径非法");
        }
        if (Files.exists(file)) {
            throw new IllegalStateException("已经有一本了：" + safeTitle);
        }
        String today = java.time.LocalDate.now().toString();
        String st = status == null || status.isBlank() ? "想读" : status;
        String fm = String.join("\n",
                "---",
                "title: " + safeTitle,
                "author: " + (author == null ? "" : author.trim()),
                "totalPage: " + Math.max(0, totalPage),
                "currentPage: 0",
                "status: " + st,
                "startDate: " + today,
                "endDate:",
                "cover: " + (cover == null ? "" : cover.trim()),
                "tags: [books]",
                "---",
                "",
                "# " + safeTitle,
                "",
                "> 作者：" + (author == null ? "" : author.trim()) + " | 总页数："
                        + Math.max(0, totalPage) + " | 状态：" + st,
                "",
                "---",
                "");
        try {
            Files.createDirectories(dir);
            Files.writeString(file, fm, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("书条目创建失败: " + e.getMessage(), e);
        }
        return toBook(safeTitle + ".md", fm);
    }

    /** 书正文（frontmatter 之后的 markdown 全文）——继续阅读用。 */
    public Map<String, Object> readContent(String relPath) {
        Path file = dir.resolve(relPath).normalize();
        if (!file.startsWith(dir) || !Files.isRegularFile(file)) {
            throw new IllegalArgumentException("书条目不存在: " + relPath);
        }
        String text = readFile(file);
        int end = text.indexOf("\n---", 3);
        String body = text;
        if (text.startsWith("---") && end > 0) {
            body = text.substring(text.indexOf('\n', end + 1) + 1);
        }
        Book b = toBook(relPath, text);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", b.title());
        m.put("body", body.trim());
        return m;
    }

    private List<Book> readBooks() {
        if (!Files.isDirectory(dir)) return List.of();
        List<Book> books = new ArrayList<>();
        try (Stream<Path> files = Files.list(dir)) {
            for (Path f : files.filter(p -> p.toString().endsWith(".md")).sorted().toList()) {
                books.add(toBook(f.getFileName().toString(), readFile(f)));
            }
        } catch (IOException e) {
            // 目录读不了按空书架
        }
        return books;
    }

    private static String readFile(Path f) {
        try {
            return Files.readString(f, StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    /** 从 md 的 YAML frontmatter 解析书条目（只取标量行，不引 YAML 库）。 */
    static Book toBook(String rel, String text) {
        String title = rel.replaceFirst("\\.md$", "");
        String author = "", status = "想读", startDate = "", cover = "";
        int totalPage = 0, currentPage = 0;
        boolean inFm = false;
        boolean fmDone = false;
        for (String line : text.split("\n")) {
            if (line.trim().equals("---")) {
                if (!inFm && !fmDone) { inFm = true; continue; }
                if (inFm) { inFm = false; fmDone = true; break; }
            }
            if (!inFm || !line.contains(":")) continue;
            int i = line.indexOf(':');
            String key = line.substring(0, i).trim();
            String val = line.substring(i + 1).trim();
            switch (key) {
                case "title" -> { if (!val.isEmpty()) title = strip(val); }
                case "author" -> author = strip(val);
                case "status" -> { if (!val.isEmpty()) status = strip(val); }
                case "totalPage" -> totalPage = num(val);
                case "currentPage" -> currentPage = num(val);
                case "startDate" -> startDate = strip(val);
                case "cover" -> cover = strip(val);
                default -> { }
            }
        }
        return new Book(rel, title, author, status, totalPage, currentPage, startDate, cover);
    }

    private static String strip(String v) {
        return v.replaceAll("^['\"]|['\"]$", "").trim();
    }

    private static int num(String v) {
        try {
            return Integer.parseInt(v.trim());
        } catch (Exception e) {
            return 0;
        }
    }
}
