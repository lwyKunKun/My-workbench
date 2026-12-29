package com.workbench.api.bookmark;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.bookmark.BookmarkCategoryEntity;
import com.workbench.infra.bookmark.BookmarkCategoryJpa;
import com.workbench.infra.bookmark.BookmarkEntity;
import com.workbench.infra.bookmark.BookmarkJpa;
import org.jsoup.Connection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 网页收藏服务（PostgreSQL pw_bookmark 为唯一真源）：
 * 分类目录增删改查、收藏增删改/置顶/打开次数统计、网页标题与图标安全抓取、浏览器书签 HTML 幂等导入。
 */
@Service
public class BookmarkService {

    private static final String CHROME_UA =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final int MAX_IMPORT_BYTES = 5 * 1024 * 1024;
    private static final int MAX_REDIRECTS = 3;

    /** Netscape 书签导出文件标签扫描（H3/A 内部不嵌套同名标签，DL 成对压栈弹栈） */
    private static final Pattern BOOKMARK_TOKEN = Pattern.compile(
            "(?is)<h3\\b[^>]*>(.*?)</h3\\s*>|<a\\b([^>]*)>(.*?)</a\\s*>|<dl\\b[^>]*>|</dl\\s*>");
    private static final Pattern HREF_ATTR = Pattern.compile(
            "(?is)\\bhref\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))");
    private static final Pattern TAGS_ATTR = Pattern.compile(
            "(?is)\\btags\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))");
    private static final Pattern NUMERIC_ENTITY = Pattern.compile("&#(x?[0-9a-fA-F]+);");

    /** 浏览器导出文件自带的最外层容器名，不作为分类/标签保留 */
    private static final Set<String> ROOT_FOLDER_NAMES = Set.of(
            "书签栏", "收藏夹栏", "收藏栏", "书签", "收藏夹", "个人收藏栏", "书签栏(全部)", "个人收藏",
            "bookmarks bar", "favorites bar", "bookmarks", "favorites", "bookmarks menu", "书签菜单",
            "other bookmarks", "其他书签", "mobile bookmarks", "移动设备书签", "mobile favorites",
            "personal toolbar", "personal bookmarks", "links");

    private final BookmarkJpa bookmarks;
    private final BookmarkCategoryJpa categories;

    public BookmarkService(BookmarkJpa bookmarks, BookmarkCategoryJpa categories) {
        this.bookmarks = bookmarks;
        this.categories = categories;
    }

    // ======================== 分类目录 ========================

    public List<BookmarkCategoryVo> listCategories() {
        return categories.findAllByOrderBySortAscIdAsc().stream()
                .map(c -> new BookmarkCategoryVo(c.id, c.name, c.sort))
                .toList();
    }

    public synchronized BookmarkCategoryVo createCategory(Map<String, Object> body) {
        String name = cleanCategoryName(body.get("name"));
        if (categories.existsByName(name)) {
            throw new ServiceException("分类「" + name + "」已存在");
        }
        BookmarkCategoryEntity e = new BookmarkCategoryEntity();
        e.name = name;
        e.sort = body.get("sort") instanceof Number n ? n.intValue() : nextCategorySort();
        e.createTime = Instant.now();
        e.updateTime = e.createTime;
        return new BookmarkCategoryVo(categories.save(e).id, name, e.sort);
    }

    public synchronized BookmarkCategoryVo updateCategory(Integer id, Map<String, Object> body) {
        BookmarkCategoryEntity e = categories.findById(id)
                .orElseThrow(() -> new ServiceException("分类不存在或已被删除"));
        String name = cleanCategoryName(body.get("name"));
        Optional<BookmarkCategoryEntity> same = categories.findByName(name);
        if (same.isPresent() && !same.get().id.equals(id)) {
            throw new ServiceException("分类「" + name + "」已存在");
        }
        e.name = name;
        if (body.get("sort") instanceof Number n) e.sort = n.intValue();
        e.updateTime = Instant.now();
        BookmarkCategoryEntity saved = categories.save(e);
        return new BookmarkCategoryVo(saved.id, saved.name, saved.sort);
    }

    /** 删除分类：先把该分类下的网页移入「未分类」（category_id 置 NULL），绝不连带删除网页 */
    @Transactional
    public synchronized Map<String, Object> deleteCategory(Integer id) {
        BookmarkCategoryEntity e = categories.findById(id)
                .orElseThrow(() -> new ServiceException("分类不存在或已被删除"));
        int moved = bookmarks.clearCategory(id);
        categories.delete(e);
        Map<String, Object> result = new HashMap<>();
        result.put("movedToUncategorized", moved);
        result.put("deletedName", e.name);
        return result;
    }

    // ======================== 收藏条目 ========================

    public List<BookmarkVo> list() {
        Map<Integer, String> categoryNames = new HashMap<>();
        for (BookmarkCategoryEntity c : categories.findAll()) {
            categoryNames.put(c.id, c.name);
        }
        return bookmarks.findAllByOrderByPinnedDescCreateTimeDescIdDesc().stream()
                .map(e -> toVo(e, categoryNames.get(e.categoryId)))
                .toList();
    }

    public synchronized BookmarkVo create(Map<String, Object> body) {
        String url = normalizeUrl(str(body.get("url")));
        Optional<BookmarkEntity> dup = findDuplicateByUrl(url, null);
        if (dup.isPresent()) {
            throw new ServiceException(duplicateMessage(dup.get()));
        }
        BookmarkEntity e = new BookmarkEntity();
        e.url = url;
        applyFields(e, body, true);
        e.createTime = Instant.now();
        e.updateTime = e.createTime;
        e.openCount = 0;
        BookmarkEntity saved = bookmarks.save(e);
        return toVo(saved, categoryNameOf(saved.categoryId));
    }

    public synchronized BookmarkVo update(Integer id, Map<String, Object> body) {
        BookmarkEntity e = bookmarks.findById(id)
                .orElseThrow(() -> new ServiceException("收藏不存在或已被删除"));
        String url = normalizeUrl(str(body.get("url")));
        Optional<BookmarkEntity> dup = findDuplicateByUrl(url, id);
        if (dup.isPresent()) {
            throw new ServiceException(duplicateMessage(dup.get()));
        }
        e.url = url;
        applyFields(e, body, false);
        e.updateTime = Instant.now();
        BookmarkEntity saved = bookmarks.save(e);
        return toVo(saved, categoryNameOf(saved.categoryId));
    }

    public synchronized BookmarkVo togglePin(Integer id, Map<String, Object> body) {
        BookmarkEntity e = bookmarks.findById(id)
                .orElseThrow(() -> new ServiceException("收藏不存在或已被删除"));
        e.pinned = body.get("pinned") instanceof Boolean b ? b : !Boolean.TRUE.equals(e.pinned);
        e.updateTime = Instant.now();
        BookmarkEntity saved = bookmarks.save(e);
        return toVo(saved, categoryNameOf(saved.categoryId));
    }

    /** 上报一次打开：原子自增次数并刷新最近打开时间，前端跳转不阻塞 */
    @Transactional
    public BookmarkVo reportOpen(Integer id) {
        if (bookmarks.incrementOpenCount(id) == 0) {
            throw new ServiceException("收藏不存在或已被删除");
        }
        BookmarkEntity saved = bookmarks.findById(id)
                .orElseThrow(() -> new ServiceException("收藏不存在或已被删除"));
        return toVo(saved, categoryNameOf(saved.categoryId));
    }

    public synchronized void delete(Integer id) {
        if (bookmarks.existsById(id)) {
            bookmarks.deleteById(id);
        }
    }

    // ======================== 自动抓取标题与图标 ========================

    /**
     * 抓取公网网页标题/描述/图标：带 SSRF 防护（拒绝内网/环回地址，重定向逐跳重新校验）与超时保护。
     * 任何抓取失败均返回 fetchOk=false 与友好提示，不抛异常打断用户操作。
     */
    public BookmarkPreviewVo preview(Map<String, Object> body) {
        String rawUrl = str(body.get("url"));
        String url;
        try {
            url = normalizeUrl(rawUrl);
        } catch (ServiceException ex) {
            return new BookmarkPreviewVo("", "", "", false, ex.getMessage());
        }
        URI uri = URI.create(url);
        String originFavicon = uri.getScheme() + "://" + uri.getRawAuthority() + "/favicon.ico";
        String currentUrl = url;
        try {
            for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                String unsafeReason = checkPublicHost(URI.create(currentUrl));
                if (unsafeReason != null) {
                    return new BookmarkPreviewVo("", "", originFavicon, false,
                            "内网或本机地址不支持自动抓取，可直接保存后手动填写标题");
                }
                Connection.Response resp = Jsoup.connect(currentUrl)
                        .userAgent(CHROME_UA)
                        .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
                        .header("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
                        .timeout(7000)
                        .maxBodySize(512 * 1024)
                        .followRedirects(false)
                        .ignoreHttpErrors(true)
                        .execute();
                int status = resp.statusCode();
                if (status >= 300 && status < 400) {
                    String location = resp.header("Location");
                    if (!StringUtils.hasText(location)) {
                        break;
                    }
                    try {
                        currentUrl = new URI(currentUrl).resolve(location.trim()).toString();
                    } catch (Exception ex) {
                        return new BookmarkPreviewVo("", "", originFavicon, false,
                                "网页跳转地址异常，请手动填写标题");
                    }
                    URI nextUri = URI.create(currentUrl);
                    String scheme = nextUri.getScheme() == null ? "" : nextUri.getScheme().toLowerCase(Locale.ROOT);
                    if (!"http".equals(scheme) && !"https".equals(scheme)) {
                        return new BookmarkPreviewVo("", "", originFavicon, false,
                                "网页跳转目标非 HTTP 协议，请手动填写标题");
                    }
                    continue;
                }
                if (status < 200 || status >= 300) {
                    return new BookmarkPreviewVo("", "", originFavicon, false,
                            "目标网页返回 HTTP " + status + "（可能存在访问限制），请手动填写标题");
                }
                String contentType = resp.contentType();
                if (contentType != null && !contentType.toLowerCase(Locale.ROOT).contains("html")
                        && !contentType.toLowerCase(Locale.ROOT).contains("xml")) {
                    return new BookmarkPreviewVo("", "", originFavicon, false,
                            "该链接不是网页（" + contentType + "），可直接保存");
                }
                Document doc = resp.parse();
                String title = firstNonBlank(
                        metaContent(doc, "meta[property=og:title]"),
                        metaContent(doc, "meta[name=og:title]"),
                        metaContent(doc, "meta[name=twitter:title]"),
                        doc.title());
                String description = firstNonBlank(
                        metaContent(doc, "meta[name=description]"),
                        metaContent(doc, "meta[property=og:description]"),
                        metaContent(doc, "meta[name=twitter:description]"));
                String favicon = extractFavicon(doc);
                if (!StringUtils.hasText(favicon)) favicon = originFavicon;
                URI finalUri = resp.url() != null ? URI.create(resp.url().toString()) : uri;
                String finalOriginFavicon = finalUri.getScheme() + "://" + finalUri.getRawAuthority() + "/favicon.ico";
                if (!StringUtils.hasText(title)) {
                    String host = displayDomain(currentUrl);
                    return new BookmarkPreviewVo(host, truncate(description, 1000), favicon, true,
                            "已获取网站图标，未读取到网页标题（已用域名填充）");
                }
                return new BookmarkPreviewVo(truncate(title.trim(), 300), truncate(description, 1000), favicon, true,
                        currentUrl.equals(url) ? "已自动获取标题与图标" : "已自动获取（跟随跳转到 " + displayDomain(currentUrl) + "）");
            }
            return new BookmarkPreviewVo("", "", originFavicon, false, "网页跳转次数过多，请手动填写标题");
        } catch (java.net.SocketTimeoutException ex) {
            return new BookmarkPreviewVo("", "", originFavicon, false, "网页响应超时，可直接保存或稍后点「自动获取」重试");
        } catch (java.net.UnknownHostException ex) {
            return new BookmarkPreviewVo("", "", originFavicon, false, "域名无法解析，请检查网址拼写后手动填写标题");
        } catch (IOException ex) {
            String msg = ex.getMessage() == null ? "" : ex.getMessage();
            if (msg.toLowerCase(Locale.ROOT).contains("timeout")) {
                return new BookmarkPreviewVo("", "", originFavicon, false, "网页响应超时，可直接保存或稍后重试");
            }
            return new BookmarkPreviewVo("", "", originFavicon, false, "暂时无法访问该网页（可能被反爬拦截），请手动填写标题");
        } catch (Exception ex) {
            return new BookmarkPreviewVo("", "", originFavicon, false, "自动获取失败，请手动填写标题后保存");
        }
    }

    // ======================== 浏览器书签 HTML 导入 ========================

    /**
     * 导入 Chrome / Edge / Safari / Firefox 导出的 Netscape bookmarks.html：
     * 最内层文件夹作为分类目录，外层上级文件夹作为标签保留层级；按 URL 幂等去重（绝不覆盖已有收藏）。
     */
    @Transactional
    public synchronized Map<String, Object> importHtml(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ServiceException("请选择要导入的书签 HTML 文件");
        }
        if (file.getSize() > MAX_IMPORT_BYTES) {
            throw new ServiceException("书签文件过大（最大支持 5MB）");
        }
        String content;
        try {
            content = new String(file.getBytes(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new ServiceException("读取书签文件失败，请重试");
        }
        if (!BOOKMARK_TOKEN.matcher(content).find()) {
            throw new ServiceException("未识别到浏览器书签格式，请上传从 Chrome / Edge / Safari 导出的书签 HTML 文件");
        }

        // 先完整解析出待导入条目（不急着建分类，只有真正落库的条目才创建分类，避免重复导入时复活已删分类）
        List<ParsedBookmark> parsedList = new ArrayList<>();
        Set<String> existingUrls = new HashSet<>(bookmarks.findAllUrls());
        Set<String> seenInFile = new HashSet<>();
        Deque<String> folderStack = new ArrayDeque<>();
        String lastH3 = null;
        int totalFound = 0;
        int skipped = 0;
        int skippedNonHttp = 0;

        Matcher m = BOOKMARK_TOKEN.matcher(content);
        while (m.find()) {
            String token = m.group(0).toLowerCase(Locale.ROOT);
            if (token.startsWith("<dl")) {
                if (lastH3 != null) {
                    folderStack.addLast(lastH3);
                    lastH3 = null;
                } else {
                    folderStack.addLast(""); // 无 H3 标题的容器占位，保证与 </DL> 严格成对弹栈
                }
            } else if (token.startsWith("</dl")) {
                if (!folderStack.isEmpty()) folderStack.removeLast();
                lastH3 = null;
            } else if (token.startsWith("<h3")) {
                lastH3 = cleanText(m.group(1));
                if (lastH3.length() > 100) lastH3 = lastH3.substring(0, 100);
            } else if (token.startsWith("<a")) {
                lastH3 = null;
                String attrs = m.group(2) == null ? "" : m.group(2);
                String rawHref = decodeEntities(matchGroup(HREF_ATTR, attrs)).trim();
                if (!isHttpUrlCandidate(rawHref)) {
                    skippedNonHttp++;
                    continue;
                }
                totalFound++;
                String url;
                try {
                    url = normalizeUrl(rawHref);
                } catch (ServiceException ex) {
                    skipped++;
                    continue;
                }
                if (existingUrls.contains(url) || !seenInFile.add(url)) {
                    skipped++;
                    continue;
                }
                List<String> chain = new ArrayList<>();
                for (String f : folderStack) {
                    if (StringUtils.hasText(f)) chain.add(f.trim());
                }
                if (!chain.isEmpty() && ROOT_FOLDER_NAMES.contains(chain.get(0).toLowerCase(Locale.ROOT))) {
                    chain.remove(0);
                }
                String categoryName = chain.isEmpty() ? null : chain.get(chain.size() - 1);
                LinkedHashSet<String> tagSet = new LinkedHashSet<>();
                if (chain.size() > 1) {
                    for (int i = 0; i < chain.size() - 1; i++) {
                        tagSet.addAll(splitTags(chain.get(i)));
                    }
                }
                String tagsAttr = decodeEntities(matchGroup(TAGS_ATTR, attrs));
                if (StringUtils.hasText(tagsAttr)) {
                    tagSet.addAll(splitTags(tagsAttr));
                }
                List<String> tags = tagSet.stream().filter(StringUtils::hasText).toList();
                String title = cleanText(m.group(3));
                if (title.isEmpty()) title = displayDomain(url);
                parsedList.add(new ParsedBookmark(url, truncate(title, 300), categoryName, tags));
            }
        }

        // 批量落库 + 按需建分类
        Map<String, Integer> categoryIdCache = new HashMap<>();
        for (BookmarkCategoryEntity c : categories.findAll()) {
            categoryIdCache.put(c.name, c.id);
        }
        int sortCursor = nextCategorySort();
        int foldersCreated = 0;
        int imported = 0;
        List<BookmarkEntity> buffer = new ArrayList<>();
        Instant now = Instant.now();
        for (ParsedBookmark p : parsedList) {
            BookmarkEntity e = new BookmarkEntity();
            e.url = p.url;
            e.title = p.title;
            URI uri = URI.create(p.url);
            e.favicon = uri.getScheme() + "://" + uri.getRawAuthority() + "/favicon.ico";
            e.description = "";
            String tagsStr = String.join(",", p.tags);
            e.tags = truncate(tagsStr, 500);
            e.pinned = false;
            e.openCount = 0;
            e.createTime = now;
            e.updateTime = now;
            if (StringUtils.hasText(p.categoryName)) {
                String catName = truncate(p.categoryName, 100);
                Integer catId = categoryIdCache.get(catName);
                if (catId == null) {
                    Optional<BookmarkCategoryEntity> found = categories.findByName(catName);
                    if (found.isPresent()) {
                        catId = found.get().id;
                    } else {
                        BookmarkCategoryEntity c = new BookmarkCategoryEntity();
                        c.name = catName;
                        c.sort = sortCursor++;
                        c.createTime = now;
                        c.updateTime = now;
                        catId = categories.save(c).id;
                        foldersCreated++;
                    }
                    categoryIdCache.put(catName, catId);
                }
                e.categoryId = catId;
            }
            buffer.add(e);
            imported++;
            if (buffer.size() >= 500) {
                bookmarks.saveAll(buffer);
                bookmarks.flush();
                buffer.clear();
            }
        }
        if (!buffer.isEmpty()) {
            bookmarks.saveAll(buffer);
            bookmarks.flush();
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalFound", totalFound);
        result.put("imported", imported);
        result.put("skipped", skipped);
        result.put("skippedNonHttp", skippedNonHttp);
        result.put("foldersCreated", foldersCreated);
        return result;
    }

    private record ParsedBookmark(String url, String title, String categoryName, List<String> tags) {
    }

    // ======================== 内部工具 ========================

    private void applyFields(BookmarkEntity e, Map<String, Object> body, boolean isCreate) {
        String title = body.get("title") == null ? "" : str(body.get("title")).trim();
        e.title = truncate(title.isEmpty() ? displayDomain(e.url) : title, 300);

        Object catObj = body.get("categoryId");
        String newCategoryName = body.get("newCategoryName") == null ? "" : str(body.get("newCategoryName")).trim();
        if (StringUtils.hasText(newCategoryName)) {
            String name = truncate(newCategoryName, 100);
            Optional<BookmarkCategoryEntity> existing = categories.findByName(name);
            if (existing.isEmpty()) {
                for (BookmarkCategoryEntity c : categories.findAll()) {
                    if (c.name.equalsIgnoreCase(name)) {
                        existing = Optional.of(c);
                        break;
                    }
                }
            }
            if (existing.isPresent()) {
                e.categoryId = existing.get().id;
            } else {
                BookmarkCategoryEntity nc = new BookmarkCategoryEntity();
                nc.name = name;
                nc.sort = nextCategorySort();
                nc.createTime = Instant.now();
                nc.updateTime = nc.createTime;
                e.categoryId = categories.save(nc).id;
            }
        } else if (catObj == null || String.valueOf(catObj).isBlank() || "null".equals(String.valueOf(catObj))) {
            e.categoryId = null;
        } else if (catObj instanceof Number n) {
            int catId = n.intValue();
            if (!categories.existsById(catId)) {
                throw new ServiceException("所选分类不存在，请重新选择");
            }
            e.categoryId = catId;
        }

        if (body.get("translatedTitle") != null) {
            String translated = str(body.get("translatedTitle")).trim();
            // 译名与原标题相同则视为无需翻译
            e.translatedTitle = translated.equals(e.title) ? "" : truncate(translated, 300);
        }

        if (body.get("description") != null) {
            e.description = truncate(str(body.get("description")).trim(), 1000);
        }
        if (body.get("translatedDescription") != null) {
            String td = str(body.get("translatedDescription")).trim();
            e.translatedDescription = td.equals(e.description) ? "" : truncate(td, 1000);
        }
        if (body.get("tags") != null) {
            e.tags = normalizeTags(body.get("tags"));
        }
        if (body.get("favicon") != null) {
            String fav = str(body.get("favicon")).trim();
            e.favicon = truncate(fav, 2000);
        } else if (!StringUtils.hasText(e.favicon) || isCreate) {
            URI uri = URI.create(e.url);
            e.favicon = uri.getScheme() + "://" + uri.getRawAuthority() + "/favicon.ico";
        }
        if (body.get("pinned") instanceof Boolean b) {
            e.pinned = b;
        } else if (isCreate) {
            e.pinned = false;
        }
    }

    private String normalizeTags(Object raw) {
        Set<String> result = new LinkedHashSet<>();
        if (raw instanceof List<?> list) {
            for (Object item : list) result.addAll(splitTags(String.valueOf(item)));
        } else if (raw != null) {
            result.addAll(splitTags(String.valueOf(raw)));
        }
        String joined = String.join(",", result);
        return truncate(joined, 500);
    }

    private Set<String> splitTags(String raw) {
        Set<String> set = new LinkedHashSet<>();
        if (raw == null) return set;
        for (String s : raw.split("[,，、;；]+")) {
            String t = s.trim();
            if (StringUtils.hasText(t) && t.length() <= 50) set.add(t);
        }
        return set;
    }

    private String cleanCategoryName(Object raw) {
        String name = raw == null ? "" : str(raw).trim();
        if (!StringUtils.hasText(name)) throw new ServiceException("请输入分类名称");
        if (name.length() > 100) throw new ServiceException("分类名称不能超过 100 个字");
        return name;
    }

    private int nextCategorySort() {
        return categories.findAll().stream()
                .map(c -> c.sort == null ? 0 : c.sort)
                .max(Integer::compareTo)
                .orElse(0) + 1;
    }

    private String categoryNameOf(Integer categoryId) {
        if (categoryId == null) return null;
        return categories.findById(categoryId).map(c -> c.name).orElse(null);
    }

    private BookmarkVo toVo(BookmarkEntity e, String categoryName) {
        String host = "";
        try {
            host = URI.create(e.url).getHost();
        } catch (Exception ignored) {
        }
        return new BookmarkVo(
                e.id, e.categoryId, categoryName, e.title, e.translatedTitle == null ? "" : e.translatedTitle,
                e.url, displayDomain(e.url),
                e.favicon == null ? "" : e.favicon,
                e.description == null ? "" : e.description,
                e.translatedDescription == null ? "" : e.translatedDescription,
                splitTags(e.tags).stream().toList(),
                Boolean.TRUE.equals(e.pinned),
                e.openCount == null ? 0 : e.openCount,
                e.lastOpenTime == null ? null : e.lastOpenTime.toString(),
                e.createTime == null ? null : e.createTime.toString(),
                e.updateTime == null ? null : e.updateTime.toString()
        );
    }

    /** 规范化网址：补协议、主机小写、去默认端口/尾斜杠/锚点，便于重复校验 */
    private String normalizeUrl(String raw) {
        String u = raw == null ? "" : raw.trim();
        if (u.isEmpty()) throw new ServiceException("请输入网页地址");
        if (u.length() > 2000) throw new ServiceException("网址长度不能超过 2000 个字符");
        // 去掉首尾常见包裹字符
        while ((u.startsWith("<") && u.endsWith(">")) || (u.startsWith("\"") && u.endsWith("\""))
                || (u.startsWith("'") && u.endsWith("'"))) {
            u = u.substring(1, u.length() - 1).trim();
        }
        String lower = u.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            // 显式写了其它协议（如 javascript:、ftp:）拒绝，避免把非网址当成域名
            int colon = u.indexOf(':');
            int slash = u.indexOf('/');
            if (colon > 0 && (slash < 0 || colon < slash) && !u.substring(0, colon).contains(".")) {
                throw new ServiceException("仅支持 http:// 或 https:// 网页地址");
            }
            if (u.startsWith("//")) {
                u = "https:" + u;
            } else {
                u = "https://" + u;
            }
        }
        try {
            URI uri = URI.create(u);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                throw new ServiceException("仅支持 http:// 或 https:// 网页地址");
            }
            String host = uri.getHost();
            if (!StringUtils.hasText(host)) {
                throw new ServiceException("网址格式不正确，未识别到有效域名");
            }
            host = host.toLowerCase(Locale.ROOT);
            // 去掉默认端口
            int port = uri.getPort();
            if (("http".equals(scheme) && port == 80) || ("https".equals(scheme) && port == 443)) {
                port = -1;
            }
            // 路径：空与 "/" 视为同一；其它路径去掉末尾多余 /
            String path = uri.getRawPath();
            if (path == null || path.isEmpty() || "/".equals(path)) {
                path = "";
            } else {
                while (path.length() > 1 && path.endsWith("/")) {
                    path = path.substring(0, path.length() - 1);
                }
            }
            String query = uri.getRawQuery();
            if (query != null && query.isEmpty()) query = null;

            StringBuilder sb = new StringBuilder(scheme).append("://").append(host);
            if (port > 0) sb.append(':').append(port);
            sb.append(path);
            if (query != null) sb.append('?').append(query);
            // 故意丢弃 fragment（#...），锚点不参与收藏去重
            String normalized = sb.toString();
            if (normalized.length() > 2000) {
                throw new ServiceException("网址长度不能超过 2000 个字符");
            }
            return normalized;
        } catch (ServiceException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ServiceException("网址格式不正确，请检查后重试");
        }
    }

    /**
     * 按规范化后的网址查重（兼容历史未规范化数据）。
     * excludeId 非空时用于编辑场景排除自身。
     */
    private Optional<BookmarkEntity> findDuplicateByUrl(String canonicalUrl, Integer excludeId) {
        Optional<BookmarkEntity> exact = bookmarks.findByUrl(canonicalUrl);
        if (exact.isPresent() && (excludeId == null || !excludeId.equals(exact.get().id))) {
            return exact;
        }
        for (BookmarkEntity b : bookmarks.findAll()) {
            if (excludeId != null && excludeId.equals(b.id)) continue;
            if (canonicalUrl.equals(b.url)) return Optional.of(b);
            try {
                if (canonicalUrl.equals(normalizeUrl(b.url))) return Optional.of(b);
            } catch (ServiceException ignored) {
                // 历史脏数据无法规范化则跳过，仅按原样比对
            }
        }
        return Optional.empty();
    }

    private String duplicateMessage(BookmarkEntity existing) {
        String title = StringUtils.hasText(existing.title) ? existing.title.trim() : displayDomain(existing.url);
        if (title.length() > 40) title = title.substring(0, 40) + "…";
        return "该网址已收藏为「" + title + "」，请勿重复添加";
    }

    private boolean isHttpUrlCandidate(String raw) {
        if (!StringUtils.hasText(raw)) return false;
        String u = raw.trim().toLowerCase(Locale.ROOT);
        if (u.startsWith("http://") || u.startsWith("https://")) return true;
        if (u.startsWith("//")) return true;
        // 未写协议的裸域名（如 example.com/path）允许；带其它协议前缀的跳过
        int colon = raw.indexOf(':');
        int slash = raw.indexOf('/');
        if (colon > 0 && (slash < 0 || colon < slash) && !raw.substring(0, colon).contains(".")) {
            return false;
        }
        return raw.contains(".");
    }

    /** SSRF 防护：校验目标域名解析出的所有 IP 均非环回/内网/链路本地/保留地址；安全返回 null，否则返回原因 */
    private String checkPublicHost(URI uri) throws IOException {
        String host = uri.getHost();
        if (!StringUtils.hasText(host)) return "缺少有效主机名";
        String lowerHost = host.toLowerCase(Locale.ROOT);
        if (lowerHost.equals("localhost") || lowerHost.endsWith(".localhost") || lowerHost.endsWith(".local")
                || lowerHost.endsWith(".internal")) {
            return "本机或局域网域名";
        }
        InetAddress[] addresses = InetAddress.getAllByName(host);
        for (InetAddress addr : addresses) {
            if (isPrivateOrLocal(addr)) return "目标解析到内网地址";
        }
        return null;
    }

    private boolean isPrivateOrLocal(InetAddress addr) {
        if (addr.isAnyLocalAddress() || addr.isLoopbackAddress() || addr.isLinkLocalAddress()
                || addr.isSiteLocalAddress() || addr.isMulticastAddress()) {
            return true;
        }
        byte[] bytes = addr.getAddress();
        if (bytes.length == 16 && addr instanceof Inet6Address) {
            // IPv6 ULA fc00::/7 与未指定/文档段
            int first = bytes[0] & 0xff;
            if ((first & 0xfe) == 0xfc) return true;
        }
        // 处理 IPv4-mapped IPv6（如 ::ffff:127.0.0.1）
        byte[] v4 = bytes.length == 4 ? bytes : extractMappedIpv4(bytes);
        if (v4 != null) {
            int b0 = v4[0] & 0xff;
            int b1 = v4[1] & 0xff;
            if (b0 == 0 || b0 == 10 || b0 == 127 || b0 >= 224) return true;
            if (b0 == 100 && b1 >= 64 && b1 <= 127) return true; // 100.64.0.0/10 CGNAT
            if (b0 == 169 && b1 == 254) return true;              // 链路本地
            if (b0 == 172 && b1 >= 16 && b1 <= 31) return true;   // 172.16.0.0/12
            if (b0 == 192 && b1 == 168) return true;              // 192.168.0.0/16
            if (b0 == 192 && b1 == 0) return true;                // 192.0.0.0/24 等保留段
            if (b0 == 198 && (b1 == 18 || b1 == 19)) return true; // 基准测试保留段
        }
        return false;
    }

    private byte[] extractMappedIpv4(byte[] b16) {
        for (int i = 0; i < 10; i++) {
            if (b16[i] != 0) return null;
        }
        if ((b16[10] & 0xff) == 0xff && (b16[11] & 0xff) == 0xff) {
            return new byte[]{b16[12], b16[13], b16[14], b16[15]};
        }
        return null;
    }

    private String extractFavicon(Document doc) {
        String fallbackApple = null;
        for (Element link : doc.select("link[href]")) {
            String rel = link.attr("rel").toLowerCase(Locale.ROOT);
            if (!rel.contains("icon")) continue;
            String href = link.attr("href").trim();
            if (href.isEmpty() || href.toLowerCase(Locale.ROOT).startsWith("data:")) continue;
            String abs = link.absUrl("href");
            if (!StringUtils.hasText(abs)) continue;
            if (rel.contains("apple-touch-icon")) {
                if (fallbackApple == null) fallbackApple = abs;
            } else {
                return truncate(abs, 2000);
            }
        }
        return fallbackApple == null ? "" : truncate(fallbackApple, 2000);
    }

    private String metaContent(Document doc, String selector) {
        Element el = doc.selectFirst(selector);
        return el == null ? "" : el.attr("content").trim();
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (StringUtils.hasText(v)) return v;
        }
        return "";
    }

    private String displayDomain(String url) {
        try {
            String host = URI.create(url).getHost();
            if (host == null) return "";
            return host.toLowerCase(Locale.ROOT).startsWith("www.") ? host.substring(4) : host;
        } catch (Exception ex) {
            return "";
        }
    }

    private String cleanText(String raw) {
        if (raw == null) return "";
        String text = decodeEntities(raw.replaceAll("(?is)<[^>]+>", " ")).replace('\u00a0', ' ').trim();
        return text.replaceAll("\\s+", " ");
    }

    private String decodeEntities(String s) {
        if (s == null || s.isEmpty()) return "";
        String out = s;
        Matcher m = NUMERIC_ENTITY.matcher(out);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String hexOrDec = m.group(1);
            try {
                int code = hexOrDec.startsWith("x") || hexOrDec.startsWith("X")
                        ? Integer.parseInt(hexOrDec.substring(1), 16)
                        : Integer.parseInt(hexOrDec);
                m.appendReplacement(sb, Matcher.quoteReplacement(new String(Character.toChars(code))));
            } catch (Exception ex) {
                m.appendReplacement(sb, Matcher.quoteReplacement(m.group(0)));
            }
        }
        m.appendTail(sb);
        out = sb.toString();
        out = out.replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
                .replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ");
        return out.replace("&amp;", "&");
    }

    private String matchGroup(Pattern p, String text) {
        Matcher m = p.matcher(text);
        if (!m.find()) return "";
        for (int i = 1; i <= m.groupCount(); i++) {
            if (m.group(i) != null) return m.group(i);
        }
        return "";
    }

    private String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }

    private String str(Object o) {
        return o == null ? "" : String.valueOf(o);
    }
}
