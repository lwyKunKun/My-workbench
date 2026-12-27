package com.workbench.api.stock;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * 全维度 AI 报告后台任务与文件归档（移植桌面端 report_task.py + report_index.py）：
 * - 报告正文按日落盘 reports/{day}_{code}.json + .md，状态落盘 tasks/{code}.json（与纯数据 data_*.json 分离）
 * - 当日已生成直接命中缓存（零 LLM 调用），refresh=true 强制重新生成
 * - 归档索引直接流式扫描报告 JSON 的 meta 字段并按文件 mtime 缓存（不引 SQLite/不改 DB，文件删除自动感知）
 */
@Service
public class StockReportService {

    private static final ObjectMapper OM = SimpleHttp.OM;
    private static final Set<String> ACTIVE_STATES = Set.of("pending", "aggregating", "generating", "assembling", "retrying");
    private static final long TASK_STALE_SECONDS = 600;
    private static final DateTimeFormatter NOW_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final Pattern FILE_RE = Pattern.compile("^(\\d{4}-\\d{2}-\\d{2})_(.+)\\.json$");
    private static final Pattern DAY_RE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");

    private final StockReportStore store;
    private final StockReportGenerator generator;

    /** 本进程正在执行的报告任务 code 集合（重启后自动清空，配合落盘状态识别中断任务） */
    private final Set<String> runningCodes = ConcurrentHashMap.newKeySet();
    private final Map<String, Object> codeLocks = new ConcurrentHashMap<>();
    private final Map<String, CachedItem> itemCache = new ConcurrentHashMap<>();

    private record CachedItem(long mtime, long size, Map<String, Object> item) {}

    public StockReportService(StockReportStore store, StockReportGenerator generator) {
        this.store = store;
        this.generator = generator;
    }

    // ---------- 任务入口 ----------

    public Map<String, Object> createTask(String code, boolean refresh, Long modelId, Long userId) {
        synchronized (lockFor(code)) {
            if (!refresh) {
                Map<String, Object> cachedReport = store.loadReport(code);
                if (cachedReport != null) {
                    String doneStatus = finalStatusOf(cachedReport);
                    Map<String, Object> st = baseStatus(code, "generate");
                    st.put("status", doneStatus);
                    st.put("cached", true);
                    st.put("chapters", chapterBrief(cachedReport));
                    st.put("progress", Map.of("done", Chapters.ALL.size(), "total", Chapters.ALL.size()));
                    writeJsonSafe(taskPath(code), st);
                    return st;
                }
            }
            Map<String, Object> existing = getTaskStatus(code);
            if (existing != null && ACTIVE_STATES.contains(String.valueOf(existing.get("status"))) && isFresh(existing)) {
                Map<String, Object> out = new LinkedHashMap<>(existing);
                out.put("already_running", true);
                return out;
            }

            Map<String, Object> status = baseStatus(code, "generate");
            runningCodes.add(code);
            writeJsonSafe(taskPath(code), status);
            Thread.ofVirtual().name("stock-report-" + code).start(() -> runGenerate(code, modelId, userId));
            return new LinkedHashMap<>(status);
        }
    }

    public Map<String, Object> retryChapterAsync(String code, String key, Long userId) {
        boolean known = Chapters.ALL.stream().anyMatch(c -> c.key().equals(key));
        if (!known) throw new IllegalArgumentException("未知章节: " + key);

        synchronized (lockFor(code)) {
            Map<String, Object> report = store.loadReport(code);
            if (report == null) {
                throw new IllegalStateException("未找到 " + code + " 的当日报告");
            }
            Map<String, Object> existing = getTaskStatus(code);
            if (existing != null && ACTIVE_STATES.contains(String.valueOf(existing.get("status"))) && isFresh(existing)) {
                Map<String, Object> out = new LinkedHashMap<>(existing);
                out.put("already_running", true);
                return out;
            }

            List<Map<String, Object>> brief = chapterBrief(report);
            int doneCount = 0;
            for (Map<String, Object> b : brief) {
                if ("ok".equals(b.get("state"))) doneCount++;
                if (key.equals(b.get("key"))) b.put("state", "generating");
            }
            Map<String, Object> status = baseStatus(code, "retry_chapter");
            status.put("status", "retrying");
            status.put("current_chapter", key);
            status.put("chapters", brief);
            status.put("progress", Map.of("done", Math.min(doneCount, Chapters.ALL.size()), "total", Chapters.ALL.size()));
            runningCodes.add(code);
            writeJsonSafe(taskPath(code), status);
            Thread.ofVirtual().name("stock-report-retry-" + code).start(() -> runRetry(code, key, userId));
            return new LinkedHashMap<>(status);
        }
    }

    public Map<String, Object> getTaskStatus(String code) {
        Path path = taskPath(code);
        Map<String, Object> status = StockReportStore.readJson(path);
        if (status == null) return null;
        String s = String.valueOf(status.get("status"));
        if (ACTIVE_STATES.contains(s) && !runningCodes.contains(code)) {
            // 进程重启遗留的进行中任务：标记失败可重跑（运行中的任务一定在 runningCodes 中）
            status.put("status", "failed");
            status.put("error", "服务重启导致任务中断，请重新生成");
            status.put("current_chapter", null);
            status.put("updated_at", now());
            StockReportStore.writeJson(path, status);
        }
        return status;
    }

    public Map<String, Object> loadReport(String code, String date) {
        if (date != null && !date.isBlank()) {
            StockReportStore.validatedDay(date);
            return store.loadReport(code, date);
        }
        return store.loadReport(code);
    }

    // ---------- 后台执行 ----------

    private void runGenerate(String code, Long modelId, Long userId) {
        try {
            writeStatus(code, mapOf("status", "aggregating", "current_chapter", "正在聚合全维度数据…", "error", null));
            Map<String, Object> report = generator.generateReport(code, modelId, userId, progressCallback(code));
            Map<String, Object> meta = asMap(report.get("meta"));
            meta.put("source", "web");
            report.put("meta", meta);

            String day = resolveDay(meta);
            writeStatus(code, mapOf("status", "assembling", "current_chapter", "正在拼装报告…"));
            store.saveReport(code, day, report, strOrEmpty(report.get("full_markdown")));

            writeStatus(code, mapOf(
                    "status", finalStatusOf(report),
                    "progress", Map.of("done", Chapters.ALL.size(), "total", Chapters.ALL.size()),
                    "current_chapter", null,
                    "chapters", chapterBrief(report),
                    "error", null));
        } catch (Exception e) {
            writeStatus(code, mapOf("status", "failed", "error", rootMessage(e), "current_chapter", null));
        } finally {
            runningCodes.remove(code);
        }
    }

    private void runRetry(String code, String key, Long userId) {
        try {
            Map<String, Object> report = store.loadReport(code);
            if (report == null) throw new IllegalStateException("未找到 " + code + " 的当日报告");
            Map<String, Object> updated = generator.retryChapter(report, key, null, userId, progressCallback(code));
            store.saveReport(code, StockReportStore.today(), updated, strOrEmpty(updated.get("full_markdown")));
            writeStatus(code, mapOf(
                    "status", finalStatusOf(updated),
                    "progress", Map.of("done", Chapters.ALL.size(), "total", Chapters.ALL.size()),
                    "current_chapter", null,
                    "chapters", chapterBrief(updated),
                    "error", null));
        } catch (Exception e) {
            writeStatus(code, mapOf("status", "failed", "error", rootMessage(e), "current_chapter", null));
        } finally {
            runningCodes.remove(code);
        }
    }

    private java.util.function.Consumer<Map<String, Object>> progressCallback(String code) {
        return patch -> {
            Map<String, Object> filtered = new LinkedHashMap<>();
            for (String k : List.of("status", "current_chapter", "chapters", "progress", "error")) {
                if (patch.get(k) != null) filtered.put(k, patch.get(k));
            }
            if (!filtered.isEmpty()) writeStatus(code, filtered);
        };
    }

    private void writeStatus(String code, Map<String, Object> patch) {
        synchronized (lockFor(code)) {
            Path path = taskPath(code);
            Map<String, Object> status = StockReportStore.readJson(path);
            if (status == null) {
                status = new LinkedHashMap<>();
                status.put("code", code);
            }
            status.putAll(patch);
            status.put("updated_at", now());
            StockReportStore.writeJson(path, status);
        }
    }

    private Path taskPath(String code) {
        // tasks/{code}.json；纯数据任务使用 data_{code}.json，互不冲突
        return store.taskDir.resolve(code + ".json");
    }

    private static Map<String, Object> baseStatus(String code, String operation) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("task_id", java.util.UUID.randomUUID().toString().replace("-", ""));
        m.put("code", code);
        m.put("operation", operation);
        m.put("status", "pending");
        m.put("cached", false);
        m.put("current_chapter", null);
        m.put("chapters", Chapters.initialChapterStates());
        m.put("progress", mapOf("done", 0, "total", Chapters.ALL.size()));
        m.put("error", null);
        m.put("created_at", now());
        m.put("updated_at", now());
        return m;
    }

    private static List<Map<String, Object>> chapterBrief(Map<String, Object> report) {
        Map<String, String> states = new LinkedHashMap<>();
        for (Map<String, Object> c : asMapList(report.get("chapters"))) {
            if (c.get("key") != null) states.put(String.valueOf(c.get("key")), strOrEmpty(c.get("state")));
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (Chapters.Def def : Chapters.ALL) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", def.key());
            m.put("title", def.title());
            m.put("state", states.getOrDefault(def.key(), "ok"));
            list.add(m);
        }
        return list;
    }

    /** 任一章节失败 → done_with_warnings（前端与 done 同样加载报告，同时提示可单章重试） */
    static String finalStatusOf(Map<String, Object> report) {
        for (Map<String, Object> c : asMapList(report.get("chapters"))) {
            String s = strOrEmpty(c.get("state"));
            if ("comment_failed".equals(s) || "data_failed".equals(s)) return "done_with_warnings";
        }
        return "done";
    }

    private static boolean isFresh(Map<String, Object> status) {
        Object raw = status.get("updated_at");
        if (raw == null) return false;
        try {
            LocalDateTime updated = LocalDateTime.parse(String.valueOf(raw), NOW_FMT);
            return ChronoUnit.SECONDS.between(updated, LocalDateTime.now()) < TASK_STALE_SECONDS;
        } catch (Exception e) {
            return false;
        }
    }

    private static String resolveDay(Map<String, Object> meta) {
        String gen = strOrEmpty(meta.get("generated_at"));
        String day = gen.length() >= 10 ? gen.substring(0, 10) : "";
        return DAY_RE.matcher(day).matches() ? day : StockReportStore.today();
    }

    // ---------- 归档列表索引（流式读取 meta + 按 mtime 缓存） ----------

    public Map<String, Object> listReports(String date, String industry, String market, String keyword,
                                          int page, int pageSize) {
        if (date != null && !date.isBlank() && !DAY_RE.matcher(date).matches()) {
            throw new IllegalArgumentException("date 须为 YYYY-MM-DD");
        }
        List<Map<String, Object>> allItems = scanIndex(date);

        // 筛选项全集（与桌面端 SQL DISTINCT 一致：不受当前筛选条件影响）
        List<String> dates = allItems.stream().map(m -> strOrEmpty(m.get("date"))).distinct().sorted(Comparator.reverseOrder()).toList();
        List<String> industries = allItems.stream().map(m -> strOrEmpty(m.get("industry")))
                .filter(s -> !s.isEmpty()).distinct().sorted().toList();

        String ind = (industry != null && !industry.isBlank()) ? industry.trim() : null;
        String kw = (keyword != null && !keyword.isBlank()) ? keyword.trim().toLowerCase() : null;
        String mkt = (market != null && !market.isBlank()) ? market.trim() : null;

        List<Map<String, Object>> filtered = new ArrayList<>();
        for (Map<String, Object> item : allItems) {
            if (date != null && !date.isBlank() && !date.equals(item.get("date"))) continue;
            if (ind != null && !ind.equals(item.get("industry"))) continue;
            if (mkt != null && !mkt.equals(item.get("market"))) continue;
            if (kw != null) {
                String name = strOrEmpty(item.get("name")).toLowerCase();
                String code = strOrEmpty(item.get("code")).toLowerCase();
                if (!name.contains(kw) && !code.contains(kw)) continue;
            }
            filtered.add(item);
        }
        filtered.sort(Comparator
                .comparing((Map<String, Object> m) -> strOrEmpty(m.get("date")), Comparator.reverseOrder())
                .thenComparing(m -> strOrEmpty(m.get("generated_at")), Comparator.reverseOrder())
                .thenComparing(m -> strOrEmpty(m.get("code"))));

        int p = Math.max(1, page);
        int ps = Math.min(100, Math.max(1, pageSize));
        int total = filtered.size();
        int totalPages = (total + ps - 1) / ps;
        int effectivePage = totalPages > 0 ? Math.min(p, totalPages) : 1;
        int from = Math.min(total, (effectivePage - 1) * ps);
        int to = Math.min(total, from + ps);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", new ArrayList<>(filtered.subList(from, to)));
        out.put("dates", dates);
        out.put("industries", industries);
        out.put("total", total);
        out.put("page", effectivePage);
        out.put("page_size", ps);
        out.put("total_pages", totalPages);
        return out;
    }

    private List<Map<String, Object>> scanIndex(String dateFilter) {
        List<Map<String, Object>> out = new ArrayList<>();
        Set<String> liveKeys = ConcurrentHashMap.newKeySet();
        try (var stream = Files.list(store.reportDir)) {
            List<Path> files = stream.filter(p -> {
                var m = FILE_RE.matcher(p.getFileName().toString());
                return m.matches() && (dateFilter == null || dateFilter.isBlank() || dateFilter.equals(m.group(1)));
            }).toList();
            for (Path f : files) {
                String key = f.toString();
                liveKeys.add(key);
                try {
                    long mtime = Files.getLastModifiedTime(f).toMillis();
                    long size = Files.size(f);
                    CachedItem cached = itemCache.get(key);
                    Map<String, Object> item = (cached != null && cached.mtime == mtime && cached.size == size)
                            ? cached.item() : extractIndexItem(f);
                    if (item != null) {
                        itemCache.put(key, new CachedItem(mtime, size, item));
                        out.add(item);
                    }
                } catch (Exception ignored) {
                    // 单文件损坏不阻塞列表
                }
            }
            if (dateFilter == null || dateFilter.isBlank()) {
                itemCache.keySet().retainAll(liveKeys);
            }
        } catch (Exception ignored) {
            // 目录不可读返回空
        }
        return out;
    }

    /** 流式解析报告 JSON：只构建 meta，跳过 snapshot/chapters/full_markdown 大字段 */
    private Map<String, Object> extractIndexItem(Path file) {
        String fileName = file.getFileName().toString();
        var fm = FILE_RE.matcher(fileName);
        String fileDate = fm.matches() ? fm.group(1) : "";

        Map<String, Object> meta = new LinkedHashMap<>();
        String code = null, name = null;
        try (InputStream in = Files.newInputStream(file)) {
            try (JsonParser p = OM.getFactory().createParser(in)) {
                if (p.nextToken() != JsonToken.START_OBJECT) return null;
                while (p.nextToken() == JsonToken.FIELD_NAME) {
                    String field = p.currentName();
                    p.nextToken();
                    switch (field) {
                        case "code" -> code = p.getValueAsString();
                        case "name" -> name = p.getValueAsString();
                        case "meta" -> meta = OM.readValue(p, new TypeReference<Map<String, Object>>() {});
                        default -> p.skipChildren();
                    }
                }
            }
        } catch (Exception e) {
            return null;
        }

        String c = firstNonEmpty(strOrEmpty(meta.get("code")), strOrEmpty(code), fileName.replaceFirst("\\.json$", ""));
        String n = firstNonEmpty(strOrEmpty(meta.get("name")), strOrEmpty(name));
        String gen = strOrEmpty(meta.get("generated_at"));
        String day = firstNonEmpty(fileDate, gen.length() >= 10 ? gen.substring(0, 10) : LocalDate.now().toString());

        Map<String, Object> usage = asMap(meta.get("usage"));
        long totalTokens = asNum(usage.get("total_tokens")).longValue();
        if (totalTokens <= 0) {
            totalTokens = asNum(usage.get("prompt_tokens")).longValue() + asNum(usage.get("completion_tokens")).longValue();
        }
        String source = strOrEmpty(meta.get("source"));
        if (!"desktop".equals(source) && !"web".equals(source)) source = "web";
        String market = firstNonEmpty(strOrEmpty(meta.get("market")), "CN").toUpperCase();

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("market", market);
        item.put("code", c);
        item.put("name", n);
        item.put("date", day);
        item.put("industry", strOrEmpty(meta.get("industry")));
        item.put("source", source);
        item.put("generated_at", gen);
        item.put("model", firstNonEmpty(strOrEmpty(meta.get("model_name")), strOrEmpty(meta.get("model"))));
        item.put("total_tokens", totalTokens);
        item.put("duration_s", meta.getOrDefault("duration_s", 0));
        item.put("price", meta.get("price"));
        item.put("change_pct", meta.get("change_pct"));
        item.put("pe_ttm", meta.get("pe_ttm"));
        return item;
    }

    // ---------- 小工具 ----------

    private Object lockFor(String code) {
        return codeLocks.computeIfAbsent(code, k -> new Object());
    }

    private static void writeJsonSafe(Path path, Map<String, Object> data) {
        StockReportStore.writeJson(path, data);
    }

    private static String now() {
        return LocalDateTime.now().format(NOW_FMT);
    }

    private static String strOrEmpty(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private static String firstNonEmpty(String... vals) {
        for (String v : vals) {
            if (v != null && !v.isEmpty()) return v;
        }
        return "";
    }

    private static Map<String, Object> mapOf(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            m.put(String.valueOf(kv[i]), kv[i + 1]);
        }
        return m;
    }

    private static Number asNum(Object o) {
        return o instanceof Number n ? n : 0;
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t
                && (t.getMessage() == null || t.getMessage().isBlank())) {
            t = t.getCause();
        }
        String msg = t.getMessage() != null && !t.getMessage().isBlank() ? t.getMessage() : t.toString();
        return msg.length() > 300 ? msg.substring(0, 300) : msg;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object o) {
        if (o instanceof Map<?, ?> m) {
            Map<String, Object> out = new LinkedHashMap<>();
            for (Map.Entry<?, ?> en : m.entrySet()) {
                if (en.getKey() != null) out.put(String.valueOf(en.getKey()), en.getValue());
            }
            return out;
        }
        return new LinkedHashMap<>();
    }

    private static List<Map<String, Object>> asMapList(Object o) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (o instanceof Iterable<?> it) {
            for (Object item : it) {
                if (item instanceof Map<?, ?> m) {
                    Map<String, Object> copy = new LinkedHashMap<>();
                    for (Map.Entry<?, ?> en : m.entrySet()) {
                        if (en.getKey() != null) copy.put(String.valueOf(en.getKey()), en.getValue());
                    }
                    out.add(copy);
                }
            }
        }
        return out;
    }
}
