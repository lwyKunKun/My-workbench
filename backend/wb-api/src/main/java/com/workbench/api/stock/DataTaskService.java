package com.workbench.api.stock;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 全维度纯数据采集任务 —— 从 a-stock-data-desktop data_task.py 移植。
 * 零 token：只聚合数据不调用 AI。
 * 缓存策略：优先读当日纯数据快照（snapshots/{day}_{code}.json），其次复用当日 AI 报告快照；
 * 后台虚拟线程采集，状态落盘（tasks/data_{code}.json），进程重启可读最近状态。
 */
@Service
public class DataTaskService {

    private static final String NOW_FMT = "yyyy-MM-dd HH:mm:ss";

    private final Path snapshotDir;
    private final Path taskDir;
    private final FullAggregatorService aggregator;
    private final ChapterMdService chapterMd;
    private final StockReportStore reportStore;

    private final Map<String, Object> locks = new ConcurrentHashMap<>();

    public DataTaskService(FullAggregatorService aggregator,
                           ChapterMdService chapterMd,
                           StockReportStore reportStore) {
        this.snapshotDir = reportStore.snapshotDir;
        this.taskDir = reportStore.taskDir;
        this.aggregator = aggregator;
        this.chapterMd = chapterMd;
        this.reportStore = reportStore;
    }

    public record CollectResult(boolean cached, boolean reusedReport, boolean alreadyRunning, Map<String, Object> status) {}

    /** 发起采集：非 refresh 且当日缓存存在直接返回 done(cached=true)。 */
    public CollectResult createCollectTask(String code, boolean refresh) {
        Object lock = locks.computeIfAbsent(code, k -> new Object());
        synchronized (lock) {
            if (!refresh) {
                Map<String, Object> cached = loadData(code, null);
                if (cached != null) {
                    return new CollectResult(true, false, false, simpleStatus(code, "done", true));
                }
                Map<String, Object> reused = tryReuseReport(code);
                if (reused != null) {
                    StockReportStore.writeJson(snapshotPath(code, null), reused);
                    Map<String, Object> st = simpleStatus(code, "done", true);
                    st.put("reused_report", true);
                    return new CollectResult(true, true, false, st);
                }
            }

            Map<String, Object> existing = getDataStatus(code);
            if (existing != null && isActive(String.valueOf(existing.get("status")))) {
                return new CollectResult(false, false, true, existing);
            }

            Map<String, Object> status = new LinkedHashMap<>();
            status.put("task_id", java.util.UUID.randomUUID().toString().replace("-", ""));
            status.put("code", code);
            status.put("status", "pending");
            status.put("cached", false);
            status.put("current_chapter", "正在连接数据源…");
            status.put("progress", Map.of("done", 0, "total", Chapters.ALL.size()));
            status.put("error", null);
            status.put("created_at", now());
            status.put("updated_at", now());
            StockReportStore.writeJson(taskPath(code), status);

            Thread.ofVirtual().name("stock-data-" + code).start(() -> runCollect(code));
            return new CollectResult(false, false, false, status);
        }
    }

    public Map<String, Object> getDataStatus(String code) {
        return StockReportStore.readJson(taskPath(code));
    }

    public Map<String, Object> loadData(String code, String day) {
        validatedDay(day);
        Map<String, Object> snapshot = StockReportStore.readJson(snapshotPath(code, day));
        if (snapshot != null) {
            // 从当日快照文件读取即视为缓存命中，原采集时间保留在 fetched_at
            snapshot.put("cached", true);
        }
        return snapshot;
    }

    // ---------- 内部 ----------

    private void runCollect(String code) {
        Map<String, Object> init = new LinkedHashMap<>();
        init.put("status", "aggregating");
        init.put("current_chapter", "正在连接数据源…");
        writeStatus(code, init);
        try {
            Map<String, Object> snapshot = aggregator.buildFullSnapshot(code, patch -> {
                Map<String, Object> allowed = new LinkedHashMap<>();
                if (patch.get("current_chapter") != null) {
                    allowed.put("current_chapter", patch.get("current_chapter"));
                }
                if (!allowed.isEmpty()) {
                    writeStatus(code, allowed);
                }
            });
            Map<String, Object> payload = dataPayload(snapshot, false);
            StockReportStore.writeJson(snapshotPath(code, null), payload);
            Map<String, Object> done = new LinkedHashMap<>();
            done.put("status", "done");
            done.put("current_chapter", null);
            done.put("error", null);
            done.put("fetched_at", payload.get("fetched_at"));
            writeStatus(code, done);
        } catch (Exception e) {
            Map<String, Object> failed = new LinkedHashMap<>();
            failed.put("status", "failed");
            failed.put("error", String.valueOf(e.getMessage()));
            failed.put("current_chapter", null);
            writeStatus(code, failed);
        }
    }

    private Map<String, Object> tryReuseReport(String code) {
        Map<String, Object> report = reportStore.loadReport(code);
        if (report == null || !(report.get("snapshot") instanceof Map<?, ?>)) {
            return null;
        }
        Map<String, Object> snapshot = new LinkedHashMap<>();
        for (Map.Entry<?, ?> en : ((Map<?, ?>) report.get("snapshot")).entrySet()) {
            snapshot.put(String.valueOf(en.getKey()), en.getValue());
        }
        if (!snapshot.containsKey("fetched_at")) {
            Object metaGen = report.get("meta") instanceof Map<?, ?> m ? m.get("generated_at") : null;
            snapshot.put("fetched_at", metaGen != null ? metaGen : now());
        }
        return dataPayload(snapshot, true);
    }

    private Map<String, Object> dataPayload(Map<String, Object> snapshot, boolean cached) {
        List<Map<String, Object>> chapterList = new ArrayList<>();
        for (Chapters.Def def : Chapters.ALL) {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("key", def.key());
            c.put("title", def.title());
            c.put("data_md", chapterMd.renderChapterData(def.key(), snapshot));
            chapterList.add(c);
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("code", snapshot.get("code"));
        payload.put("name", snapshot.get("name"));
        payload.put("fetched_at", snapshot.getOrDefault("fetched_at", now()));
        payload.put("cached", cached);
        payload.put("chapters", chapterList);
        payload.put("errors", snapshot.getOrDefault("errors", Map.of()));
        payload.put("source_errors", snapshot.getOrDefault("source_errors", Map.of()));
        payload.put("snapshot", snapshot);
        return payload;
    }

    private Map<String, Object> simpleStatus(String code, String status, boolean cached) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("status", status);
        m.put("cached", cached);
        return m;
    }

    private void writeStatus(String code, Map<String, Object> patch) {
        synchronized (locks.computeIfAbsent(code, k -> new Object())) {
            Map<String, Object> current = getDataStatus(code);
            Map<String, Object> status = current != null ? new LinkedHashMap<>(current) : new LinkedHashMap<>();
            status.putIfAbsent("code", code);
            status.putAll(patch);
            status.put("updated_at", now());
            StockReportStore.writeJson(taskPath(code), status);
        }
    }

    private Path snapshotPath(String code, String day) {
        String d = (day != null && !day.isEmpty()) ? day : StockReportStore.today();
        return snapshotDir.resolve(d + "_" + code + ".json");
    }

    private Path taskPath(String code) {
        return taskDir.resolve("data_" + code + ".json");
    }

    private static void validatedDay(String day) {
        if (day != null && !day.isEmpty()) {
            StockReportStore.validatedDay(day);
        }
    }

    private static boolean isActive(String status) {
        return status != null && (status.equals("pending") || status.equals("aggregating"));
    }

    private static String now() {
        return java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern(NOW_FMT));
    }
}
