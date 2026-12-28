package com.workbench.api.life;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.life.BookEntity;
import com.workbench.infra.life.BookJpa;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

/**
 * 阅读书架（PostgreSQL pw_book 为唯一真源）：
 * 书架增删改查 + 进度与状态/读完日期自动联动 + 从 Obsidian 书籍目录一次性幂等导入（只读原文件，不删不改）。
 */
@Service
public class ReadingService {

    public static final String WANT = "想读";
    public static final String READING = "在读";
    public static final String DONE = "已读完";
    private static final List<String> STATUSES = List.of(WANT, READING, DONE);

    private final BookJpa books;
    private final String booksDir;

    public ReadingService(BookJpa books, @Value("${workbench.books-dir}") String booksDir) {
        this.books = books;
        this.booksDir = booksDir;
    }

    /** 全部书籍（按最近更新时间倒序），前端本地做状态/标签/搜索/排序筛选 */
    public List<BookVo> list() {
        return books.findAllByOrderByUpdateTimeDescIdDesc().stream().map(this::toVo).toList();
    }

    /** 新增书籍 */
    public synchronized BookVo create(Map<String, Object> body) {
        BookEntity e = new BookEntity();
        String nowStatus = str(body.get("status"), WANT);
        validateStatus(nowStatus);
        e.status = nowStatus;
        e.title = validTitle(body.get("title"));
        e.author = validLen(str(body.get("author"), ""), 200, "作者");
        e.totalPage = validNonNeg(body.get("totalPage"), "总页数", 0);
        Integer cp = body.get("currentPage") == null || String.valueOf(body.get("currentPage")).isBlank()
                ? null : validNonNeg(body.get("currentPage"), "当前页码", 0);
        e.currentPage = cp == null ? (DONE.equals(nowStatus) ? e.totalPage : 0) : cp;
        validatePages(e.totalPage, e.currentPage);
        e.cover = validLen(str(body.get("cover"), ""), 1000, "封面地址");
        e.tags = normalizeTags(body.get("tags"));
        LocalDate today = LocalDate.now();
        e.startDate = parseDate(body.get("startDate"));
        if (e.startDate == null && !WANT.equals(nowStatus)) e.startDate = today;
        e.endDate = parseDate(body.get("endDate"));
        if (DONE.equals(nowStatus) && e.endDate == null) e.endDate = today;
        if (!DONE.equals(nowStatus)) e.endDate = null;
        e.sourcePath = null;
        e.createTime = Instant.now();
        e.updateTime = e.createTime;
        return toVo(books.save(e));
    }

    /** 编辑基本资料（尊重显式传入的 status，同时修正 endDate 一致性） */
    public synchronized BookVo update(Integer id, Map<String, Object> body) {
        BookEntity e = mustGet(id);
        String newStatus = body.get("status") != null && StringUtils.hasText(String.valueOf(body.get("status")))
                ? String.valueOf(body.get("status")).trim() : e.status;
        validateStatus(newStatus);
        String newTitle = validTitle(body.get("title"));
        int newTotal = validNonNeg(body.get("totalPage"), "总页数", e.totalPage);
        int newCurrent = body.get("currentPage") != null
                ? validNonNeg(body.get("currentPage"), "当前页码", e.currentPage) : e.currentPage;
        // 页数调小后原页码超界时钳到总页数（用户显式把总页数改小），否则超界报错
        if (newTotal > 0 && newCurrent > newTotal) {
            if (body.get("currentPage") == null) newCurrent = newTotal;
            else validatePages(newTotal, newCurrent);
        }
        e.title = newTitle;
        e.author = validLen(str(body.get("author"), ""), 200, "作者");
        e.totalPage = newTotal;
        e.currentPage = newCurrent;
        e.cover = validLen(str(body.get("cover"), ""), 1000, "封面地址");
        if (body.containsKey("tags")) e.tags = normalizeTags(body.get("tags"));
        e.status = newStatus;
        LocalDate today = LocalDate.now();
        LocalDate sd = body.get("startDate") != null ? parseDate(body.get("startDate")) : e.startDate;
        e.startDate = sd == null && !WANT.equals(newStatus) ? today : sd;
        LocalDate ed = body.get("endDate") != null ? parseDate(body.get("endDate")) : e.endDate;
        if (DONE.equals(newStatus)) {
            e.endDate = ed == null ? today : ed;
        } else {
            e.endDate = null;
        }
        e.updateTime = Instant.now();
        return toVo(books.save(e));
    }

    /** 更新阅读进度：页码驱动状态机（与 Obsidian Templater 规则一致），也可显式传 status 覆盖 */
    public synchronized BookVo updateProgress(Integer id, Map<String, Object> body) {
        BookEntity e = mustGet(id);
        if (body.get("currentPage") == null) throw new ServiceException("请填写当前页码");
        int newPage = validNonNeg(body.get("currentPage"), "当前页码", e.currentPage);
        validatePages(e.totalPage, newPage);
        String oldStatus = e.status;
        LocalDate today = LocalDate.now();
        e.currentPage = newPage;
        String explicitStatus = body.get("status") == null ? "" : String.valueOf(body.get("status")).trim();
        if (!explicitStatus.isEmpty()) {
            validateStatus(explicitStatus);
            e.status = explicitStatus;
            if (DONE.equals(explicitStatus)) {
                if (e.endDate == null || !DONE.equals(oldStatus)) e.endDate = today;
            } else {
                e.endDate = null;
            }
            if (e.startDate == null && !WANT.equals(explicitStatus)) e.startDate = today;
        } else {
            if (newPage == 0) {
                e.status = WANT;
                e.endDate = null;
            } else if (e.totalPage > 0 && newPage >= e.totalPage) {
                e.status = DONE;
                if (!DONE.equals(oldStatus) || e.endDate == null) e.endDate = today;
            } else {
                e.status = READING;
                if (DONE.equals(oldStatus)) e.endDate = null;
                if (e.startDate == null) e.startDate = today;
            }
        }
        e.updateTime = Instant.now();
        return toVo(books.save(e));
    }

    /** 删除书籍（只删数据库记录，不触碰 Obsidian 文件） */
    public synchronized void delete(Integer id) {
        BookEntity e = mustGet(id);
        books.delete(e);
    }

    /**
     * 从 Obsidian 书库目录（workbench.books-dir，即 05-Bookshelf/书籍list）只读导入书条目。
     * 每次调用动态解析目录；只扫第一层非隐藏 .md；要求有合法 frontmatter 且含非空 title；
     * source_path 已存在一律跳过不覆盖；剔除通用标签 books。
     */
    public synchronized Map<String, Object> importFromObsidian() {
        Path dir = Path.of(expandHome(booksDir)).normalize();
        if (!Files.isDirectory(dir)) {
            throw new ServiceException("Obsidian 书库目录不存在：" + dir);
        }
        List<Path> files;
        try (Stream<Path> stream = Files.list(dir)) {
            files = stream.filter(Files::isRegularFile)
                    .filter(p -> p.getFileName().toString().endsWith(".md"))
                    .filter(p -> !p.getFileName().toString().startsWith("."))
                    .sorted()
                    .toList();
        } catch (IOException e) {
            throw new ServiceException("读取 Obsidian 书库目录失败：" + e.getMessage());
        }

        Yaml yaml = new Yaml(new SafeConstructor(new LoaderOptions()));
        int found = 0, imported = 0, skipped = 0;
        LocalDate today = LocalDate.now();
        for (Path f : files) {
            Map<String, Object> fm = readFrontmatter(f, yaml);
            if (fm == null || !StringUtils.hasText(str(fm.get("title"), ""))) continue;
            found++;
            String fileName = f.getFileName().toString();
            if (books.existsBySourcePath(fileName)) {
                skipped++;
                continue;
            }
            BookEntity e = new BookEntity();
            e.sourcePath = fileName;
            e.title = validTitle(fm.get("title"));
            e.author = validLen(str(fm.get("author"), ""), 200, "作者");
            String st = str(fm.get("status"), WANT);
            e.status = STATUSES.contains(st) ? st : WANT;
            e.totalPage = validNonNeg(fm.get("totalPage"), "总页数", 0);
            int cp = validNonNeg(fm.get("currentPage"), "当前页码", 0);
            e.currentPage = e.totalPage > 0 ? Math.min(cp, e.totalPage) : cp;
            e.cover = validLen(str(fm.get("cover"), ""), 1000, "封面地址");
            e.tags = normalizeTags(extractTags(fm.get("tags")), true);
            e.startDate = toLocalDate(fm.get("startDate"));
            e.endDate = toLocalDate(fm.get("endDate"));
            // 与页数保持一致的状态与日期兜底
            if (e.currentPage >= e.totalPage && e.totalPage > 0) {
                e.status = DONE;
                if (e.endDate == null) e.endDate = e.startDate != null ? e.startDate : today;
            } else if (DONE.equals(e.status) && (e.currentPage == 0 || (e.totalPage > 0 && e.currentPage < e.totalPage))) {
                e.status = e.currentPage > 0 ? READING : WANT;
                e.endDate = null;
            }
            if (WANT.equals(e.status)) e.endDate = null;
            if (e.startDate == null && !WANT.equals(e.status)) e.startDate = e.endDate != null ? e.endDate : today;
            e.createTime = Instant.now();
            e.updateTime = e.createTime;
            books.save(e);
            imported++;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("found", found);
        out.put("imported", imported);
        out.put("skipped", skipped);
        return out;
    }

    private BookEntity mustGet(Integer id) {
        if (id == null) throw new ServiceException("缺少书籍 ID");
        return books.findById(id).orElseThrow(() -> new ServiceException("书籍不存在或已被删除"));
    }

    private BookVo toVo(BookEntity e) {
        int tp = e.totalPage == null ? 0 : e.totalPage;
        int cp = e.currentPage == null ? 0 : e.currentPage;
        int percent = tp <= 0 ? 0 : Math.min(100, Math.round(cp * 100f / tp));
        List<String> tagList = new ArrayList<>();
        if (StringUtils.hasText(e.tags)) {
            for (String t : e.tags.split(",")) {
                if (StringUtils.hasText(t.trim())) tagList.add(t.trim());
            }
        }
        return new BookVo(e.id, e.title, e.author, e.status, tp, cp, percent,
                e.startDate, e.endDate, e.cover == null ? "" : e.cover, tagList, e.sourcePath, e.updateTime);
    }

    private static String validTitle(Object raw) {
        String t = str(raw, "");
        if (!StringUtils.hasText(t)) throw new ServiceException("书名不能为空");
        t = t.trim();
        if (t.length() > 200) throw new ServiceException("书名不能超过 200 字");
        return t;
    }

    private static String validLen(String v, int max, String label) {
        if (v.length() > max) throw new ServiceException(label + "不能超过 " + max + " 字");
        return v;
    }

    private static int validNonNeg(Object raw, String label, int def) {
        if (raw == null) return def;
        if (raw instanceof Number n) {
            int v = n.intValue();
            if (v < 0) throw new ServiceException(label + "不能为负数");
            return v;
        }
        String s = String.valueOf(raw).trim();
        if (s.isEmpty()) return def;
        try {
            int v = Integer.parseInt(s);
            if (v < 0) throw new ServiceException(label + "不能为负数");
            return v;
        } catch (NumberFormatException ex) {
            throw new ServiceException(label + "必须是整数");
        }
    }

    private static void validatePages(int total, int current) {
        if (total > 0 && current > total) {
            throw new ServiceException("当前页码不能超过总页数 " + total);
        }
    }

    private static void validateStatus(String s) {
        if (!STATUSES.contains(s)) throw new ServiceException("状态只能是：想读 / 在读 / 已读完");
    }

    private static String str(Object v, String def) {
        if (v == null) return def;
        String s = String.valueOf(v).trim();
        return s.isEmpty() ? def : s;
    }

    /** 标签输入兼容逗号分隔字符串或数组，去空去重；stripBooks=true 时剔除通用标记 books */
    private static String normalizeTags(Object raw, boolean stripBooks) {
        Set<String> out = new LinkedHashSet<>();
        List<String> parts = new ArrayList<>();
        if (raw instanceof List<?> list) {
            for (Object o : list) parts.add(String.valueOf(o));
        } else if (raw != null) {
            for (String s : String.valueOf(raw).split("[,，、]")) parts.add(s);
        }
        for (String p : parts) {
            String t = p.trim();
            if (t.isEmpty()) continue;
            if (stripBooks && "books".equalsIgnoreCase(t)) continue;
            out.add(t);
        }
        return validLen(String.join(",", out), 500, "标签");
    }

    private static String normalizeTags(Object raw) {
        return normalizeTags(raw, false);
    }

    private static List<String> extractTags(Object raw) {
        if (raw == null) return List.of();
        if (raw instanceof List<?> list) {
            List<String> r = new ArrayList<>();
            for (Object o : list) r.add(String.valueOf(o));
            return r;
        }
        List<String> r = new ArrayList<>();
        for (String s : String.valueOf(raw).split("[,，、]")) r.add(s);
        return r;
    }

    private static LocalDate parseDate(Object raw) {
        if (raw == null || String.valueOf(raw).isBlank()) return null;
        try {
            return LocalDate.parse(String.valueOf(raw).trim().substring(0, 10));
        } catch (Exception e) {
            throw new ServiceException("日期格式应为 yyyy-MM-dd");
        }
    }

    /** SnakeYAML 对未加引号的 yyyy-MM-dd 会解析成 java.util.Date（UTC 零点），单独处理防止时区偏一天 */
    private static LocalDate toLocalDate(Object raw) {
        if (raw == null) return null;
        if (raw instanceof LocalDate d) return d;
        if (raw instanceof java.util.Date d) {
            return Instant.ofEpochMilli(d.getTime()).atZone(ZoneOffset.UTC).toLocalDate();
        }
        String s = String.valueOf(raw).trim();
        if (s.isEmpty()) return null;
        try {
            return LocalDate.parse(s.substring(0, Math.min(10, s.length())));
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** 只解析开头的 --- ... --- frontmatter 块，正文里再有分隔线也不受影响 */
    private static Map<String, Object> readFrontmatter(Path f, Yaml yaml) {
        try {
            String text = Files.readString(f, StandardCharsets.UTF_8);
            if (!text.startsWith("---")) return null;
            int firstNl = text.indexOf('\n');
            if (firstNl < 0) return null;
            int closeIdx = -1;
            String[] lines = text.split("\n", -1);
            StringBuilder fmText = new StringBuilder();
            for (int i = 1; i < lines.length; i++) {
                if (lines[i].trim().equals("---") || lines[i].trim().equals("...")) {
                    closeIdx = i;
                    break;
                }
                fmText.append(lines[i]).append('\n');
            }
            if (closeIdx < 0) return null;
            Object parsed = yaml.load(fmText.toString());
            if (parsed instanceof Map<?, ?> map) {
                Map<String, Object> out = new LinkedHashMap<>();
                for (Map.Entry<?, ?> en : map.entrySet()) {
                    if (en.getKey() != null) out.put(String.valueOf(en.getKey()), en.getValue());
                }
                return out;
            }
            return null;
        } catch (Exception e) {
            // 单个文件 frontmatter 损坏跳过，不影响其它书导入
            return null;
        }
    }

    private static String expandHome(String p) {
        return p != null && p.startsWith("~")
                ? System.getProperty("user.home") + p.substring(1) : p;
    }
}
