package com.workbench.api.stock;

import com.workbench.api.admin.AiUsageService;
import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.api.kb.AiChatModelResolver.Resolved;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 十二章 AI 报告生成编排（移植桌面端 report_generator.py + llm_client.py）：
 * - 先并发抓全量数据底座（零 token），再 3 路并发为 11 章写引用块点评，最后汇总生成「十、综合评估」
 * - 模型走模型中心绑定（AiFeature.STOCK_REPORT）+ 可选 modelId 覆盖；每次调用 token 计入 pw_ai_usage_log
 * - 单次超时 180s、最多重试 2 次（共 3 次尝试，退避 1s/2s），推理耗尽 finish_reason=length 自动抬额 4096 再试一次
 */
@Service
public class StockReportGenerator {

    public static final String FEATURE_CODE = "stock_report";

    // 与桌面端 config.py 默认参数对齐
    private static final int AI_CONCURRENCY = 3;
    private static final int CHAPTER_MAX_TOKENS = 1600;
    private static final int FINAL_MAX_TOKENS = 3500;
    private static final int AI_TIMEOUT_SECONDS = 180;
    private static final int AI_RETRIES = 2;
    private static final int REASONING_RETRY_MAX_TOKENS = 4096;
    private static final Pattern HEADING_RE = Pattern.compile("^#{1,3}\\s+(.+?)\\s*$");
    private static final DateTimeFormatter NOW_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final FullAggregatorService aggregator;
    private final ChapterMdService chapterMd;
    private final AiChatModelResolver chatResolver;
    private final AiUsageService usageService;

    /** 限制所有报告任务合计并发 LLM 请求数（避免多任务叠加打爆上游限流） */
    private final Semaphore aiSemaphore = new Semaphore(AI_CONCURRENCY);
    /** 虚拟线程执行 LLM 阻塞调用，用于包超时控制 */
    private final ExecutorService llmExecutor = Executors.newVirtualThreadPerTaskExecutor();

    public StockReportGenerator(FullAggregatorService aggregator,
                                ChapterMdService chapterMd,
                                AiChatModelResolver chatResolver,
                                AiUsageService usageService) {
        this.aggregator = aggregator;
        this.chapterMd = chapterMd;
        this.chatResolver = chatResolver;
        this.usageService = usageService;
    }

    private record LlmResult(String content, Map<String, Object> usage) {}

    private record CommentOutcome(String key, String comment, Map<String, Object> usage, String error) {}

    /** 生成完整十二章 AI 报告（不落盘，由 StockReportService 负责存储与状态） */
    public Map<String, Object> generateReport(String code, Long modelId, Long userId,
                                             Consumer<Map<String, Object>> onProgress) {
        long started = System.currentTimeMillis();
        // 先解析模型：未绑定默认模型时立即报错，避免白跑 20 秒取数
        Resolved resolved = chatResolver.resolve(AiFeature.STOCK_REPORT, modelId);

        Map<String, Object> snapshot = aggregator.buildFullSnapshot(code, patch -> {
            if (onProgress != null) {
                Map<String, Object> p = new LinkedHashMap<>();
                p.put("status", "aggregating");
                if (patch.get("current_chapter") != null) {
                    p.put("current_chapter", patch.get("current_chapter"));
                }
                onProgress.accept(p);
            }
        });

        Map<String, Map<String, Object>> states = new LinkedHashMap<>();
        for (Chapters.Def def : Chapters.ALL) {
            Map<String, Object> st = new LinkedHashMap<>();
            st.put("key", def.key());
            st.put("title", def.title());
            st.put("state", "data_ok");
            st.put("data_md", chapterMd.renderChapterData(def.key(), snapshot));
            st.put("comment_md", "");
            st.put("usage", new LinkedHashMap<String, Object>());
            states.put(def.key(), st);
        }

        // 数据源失败映射到受影响章节：附 data_warnings + 提示语；整章数据为空标 data_failed
        Map<String, Object> errors = asMap(snapshot.get("errors"));
        Map<String, Object> chaptersRaw = asMap(snapshot.get("chapters"));
        for (Map.Entry<String, Object> en : errors.entrySet()) {
            Map<String, Object> st = states.get(en.getKey());
            if (st == null) continue;
            List<String> warnings = new ArrayList<>();
            if (en.getValue() instanceof Iterable<?> it) {
                for (Object o : it) {
                    if (o != null && !String.valueOf(o).isBlank()) warnings.add(String.valueOf(o).trim());
                }
            } else if (en.getValue() != null && !String.valueOf(en.getValue()).isBlank()) {
                warnings.add(String.valueOf(en.getValue()).trim());
            }
            if (!warnings.isEmpty()) {
                st.put("data_warnings", warnings);
                st.put("data_md", st.get("data_md") + "\n\n> 部分数据源暂不可用（" + warnings.size() + " 项），其余数据不受影响。");
            }
            Object cd = chaptersRaw.get(en.getKey());
            if (!(cd instanceof Map<?, ?> m) || m.isEmpty()) {
                st.put("state", "data_failed");
            }
        }

        Object lock = new Object();
        AtomicInteger done = new AtomicInteger(0);
        List<Map<String, Object>> okUsages = new ArrayList<>();
        String stockLabel = snapshot.get("name") + "（" + snapshot.get("code") + "）";

        // 11 个非综合评估章节并发点评（按完成顺序回收进度，对齐桌面端 as_completed）
        List<Chapters.Def> commentChapters = Chapters.commentChapters();
        ExecutorService pool = Executors.newFixedThreadPool(AI_CONCURRENCY, Thread.ofVirtual().factory());
        try {
            ExecutorCompletionService<CommentOutcome> ecs = new ExecutorCompletionService<>(pool);
            for (Chapters.Def def : commentChapters) {
                final String key = def.key();
                ecs.submit(() -> {
                    Map<String, Object> ch = states.get(key);
                    if ("data_failed".equals(ch.get("state"))) {
                        return new CommentOutcome(key, null, Map.of(), null);
                    }
                    synchronized (lock) {
                        ch.put("state", "generating");
                        notifyStates(onProgress, states, "generating", String.valueOf(ch.get("title")), done.get());
                    }
                    String system = StockPrompts.COMMENT_SYSTEM
                            .replace("{stock}", stockLabel)
                            .replace("{chapter}", String.valueOf(ch.get("title")));
                    String user = "本章要求：" + StockPrompts.CHAPTER_HINTS.getOrDefault(key, "")
                            + "\n\n以下为后端确定性生成的数据：\n\n" + ch.get("data_md");
                    try {
                        LlmResult r = callLlm(resolved, system, user, CHAPTER_MAX_TOKENS, userId);
                        return new CommentOutcome(key, normalizeComment(r.content()), r.usage(), null);
                    } catch (Exception e) {
                        return new CommentOutcome(key, null, Map.of(), rootMessage(e));
                    }
                });
            }
            for (int i = 0; i < commentChapters.size(); i++) {
                CommentOutcome outcome = ecs.take().get();
                synchronized (lock) {
                    Map<String, Object> st = states.get(outcome.key());
                    if (outcome.error() != null) {
                        st.put("state", "comment_failed");
                        st.put("comment_md", "> AI 点评生成失败，可单独重试。");
                        st.put("error", outcome.error());
                    } else if (outcome.comment() == null) {
                        st.put("comment_md", "> 本章数据未获取，未调用 AI 点评。");
                    } else {
                        st.put("state", "ok");
                        st.put("comment_md", outcome.comment());
                        st.put("usage", outcome.usage());
                        okUsages.add(outcome.usage());
                    }
                    int d = done.incrementAndGet();
                    notifyStates(onProgress, states, "generating", String.valueOf(st.get("title")), d);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("报告生成被中断");
        } catch (java.util.concurrent.ExecutionException e) {
            throw new RuntimeException("报告点评任务异常: " + rootMessage(e));
        } finally {
            pool.shutdown();
        }

        // 十、综合评估：汇总关键事实 + 前章点评 + PEG 情景表，单发调用
        Map<String, Object> summary = states.get("ch10_summary");
        summary.put("state", "generating");
        notifyStates(onProgress, states, "generating", String.valueOf(summary.get("title")), done.get());

        Map<String, String> comments = new LinkedHashMap<>();
        for (Map.Entry<String, Map<String, Object>> en : states.entrySet()) {
            comments.put(en.getKey(), en.getValue().get("comment_md") != null ? String.valueOf(en.getValue().get("comment_md")) : "");
        }
        String summaryUser = "以下是确定性关键事实和前章点评：\n\n"
                + chapterMd.extractKeyFacts(snapshot, comments)
                + "\n\n以下 PEG 情景表由后端计算，请只评价：\n\n" + summary.get("data_md");
        try {
            LlmResult r = callLlm(resolved, StockPrompts.SUMMARY_SYSTEM, summaryUser, FINAL_MAX_TOKENS, userId);
            summary.put("comment_md", stripEchoedHeading(r.content(), String.valueOf(summary.get("title"))));
            summary.put("usage", r.usage());
            summary.put("state", "ok");
            okUsages.add(r.usage());
        } catch (Exception e) {
            summary.put("comment_md", "> 综合评估生成失败，可单独重试。");
            summary.put("state", "comment_failed");
            summary.put("error", rootMessage(e));
        }
        int finalDone = done.incrementAndGet();
        notifyStates(onProgress, states, "assembling", String.valueOf(summary.get("title")), finalDone);

        String generatedAt = LocalDateTime.now().format(NOW_FMT);
        Map<String, Object> track = asMap(chaptersRaw.get("ch2_track"));
        Map<String, Object> profile = asMap(track.get("profile"));
        Map<String, Object> quote = asMap(asMap(chaptersRaw.get("ch1_quote")).get("quote"));
        Map<String, Object> valuation = asMap(asMap(chaptersRaw.get("ch3_valuation")).get("valuation"));

        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("code", snapshot.get("code"));
        meta.put("name", snapshot.get("name"));
        meta.put("generated_at", generatedAt);
        meta.put("model", resolved.modelKey());
        meta.put("model_name", resolved.modelName());
        meta.put("model_id", resolved.modelId());
        meta.put("duration_s", round1((System.currentTimeMillis() - started) / 1000.0));
        meta.put("usage", sumUsages(okUsages));
        meta.put("data_errors", snapshot.getOrDefault("errors", Map.of()));
        meta.put("profile", profile);
        meta.put("industry", profile.get("industry"));
        meta.put("concept_tags", track.getOrDefault("concept_tags", List.of()));
        meta.put("price", quote.get("price"));
        meta.put("change_pct", quote.get("change_pct"));
        meta.put("pe_ttm", valuation.get("pe_ttm"));

        List<Map<String, Object>> chapterList = new ArrayList<>();
        for (Chapters.Def def : Chapters.ALL) chapterList.add(states.get(def.key()));

        Map<String, Object> report = new LinkedHashMap<>();
        report.put("code", snapshot.get("code"));
        report.put("name", snapshot.get("name"));
        report.put("meta", meta);
        report.put("chapters", chapterList);
        report.put("snapshot", snapshot);
        report.put("full_markdown", chapterMd.assembleReport(snapshot, states, Map.of("generated_at", generatedAt)));
        return report;
    }

    /** 单章重试：只重新调用该章 LLM，其余章节与原始数据保持不变（对齐桌面端 retry_report_chapter） */
    public Map<String, Object> retryChapter(Map<String, Object> report, String key, Long modelIdOverride,
                                           Long userId, Consumer<Map<String, Object>> onProgress) {
        List<Map<String, Object>> chapters = asMapList(report.get("chapters"));
        Map<String, Map<String, Object>> byKey = new LinkedHashMap<>();
        for (Map<String, Object> c : chapters) {
            if (c.get("key") != null) byKey.put(String.valueOf(c.get("key")), c);
        }
        Map<String, Object> chapter = byKey.get(key);
        if (chapter == null) {
            throw new IllegalArgumentException("报告中不存在章节: " + key);
        }
        Map<String, Object> meta = asMap(report.get("meta"));
        Long useModelId = modelIdOverride != null ? modelIdOverride : toLongOrNull(meta.get("model_id"));
        Resolved resolved = chatResolver.resolve(AiFeature.STOCK_REPORT, useModelId);

        if (onProgress != null) {
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("status", "retrying");
            p.put("current_chapter", chapter.get("title"));
            onProgress.accept(p);
        }

        Map<String, Object> snapshot = asMap(report.get("snapshot"));
        String title = String.valueOf(chapter.get("title"));
        try {
            if ("ch10_summary".equals(key)) {
                Map<String, String> comments = new LinkedHashMap<>();
                for (Map.Entry<String, Map<String, Object>> en : byKey.entrySet()) {
                    Object cm = en.getValue().get("comment_md");
                    comments.put(en.getKey(), cm != null ? String.valueOf(cm) : "");
                }
                String user = chapterMd.extractKeyFacts(snapshot, comments)
                        + "\n\n后端计算的估值情景表：\n" + (chapter.get("data_md") != null ? chapter.get("data_md") : "");
                LlmResult r = callLlm(resolved, StockPrompts.SUMMARY_SYSTEM, user, FINAL_MAX_TOKENS, userId);
                chapter.put("comment_md", stripEchoedHeading(r.content(), title));
                chapter.put("usage", r.usage());
            } else {
                String system = StockPrompts.COMMENT_SYSTEM
                        .replace("{stock}", meta.get("name") + "（" + meta.get("code") + "）")
                        .replace("{chapter}", title);
                String user = "本章要求：" + StockPrompts.CHAPTER_HINTS.getOrDefault(key, "")
                        + "\n\n" + (chapter.get("data_md") != null ? chapter.get("data_md") : "");
                LlmResult r = callLlm(resolved, system, user, CHAPTER_MAX_TOKENS, userId);
                chapter.put("comment_md", normalizeComment(r.content()));
                chapter.put("usage", r.usage());
            }
        } catch (RuntimeException e) {
            throw e;
        }

        chapter.put("state", "ok");
        chapter.remove("error");

        List<Map<String, Object>> allUsages = new ArrayList<>();
        for (Map<String, Object> c : byKey.values()) allUsages.add(asMap(c.get("usage")));
        meta.put("usage", sumUsages(allUsages));
        report.put("meta", meta);
        report.put("chapters", new ArrayList<>(chapters));
        Map<String, Map<String, Object>> ordered = new LinkedHashMap<>();
        for (Chapters.Def def : Chapters.ALL) {
            if (byKey.containsKey(def.key())) ordered.put(def.key(), byKey.get(def.key()));
        }
        String generated = meta.get("generated_at") != null ? String.valueOf(meta.get("generated_at")) : LocalDateTime.now().format(NOW_FMT);
        report.put("full_markdown", chapterMd.assembleReport(snapshot, ordered, Map.of("generated_at", generated)));
        return report;
    }

    // ---------- LLM 调用（超时 / 重试 / 推理抬额 / 用量记账） ----------

    private LlmResult callLlm(Resolved resolved, String system, String user, int maxTokens, Long userId) {
        int budget = maxTokens;
        boolean reasoningRetried = false;
        try {
            aiSemaphore.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("LLM 调用排队被中断");
        }
        try {
            while (true) {
                String finishReason = null;
                boolean gotEmptyContent = false;
                for (int attempt = 0; attempt <= AI_RETRIES; attempt++) {
                    long callStart = System.currentTimeMillis();
                    final int thisBudget = budget;
                    CompletableFuture<ChatResponse> future = CompletableFuture.supplyAsync(() ->
                                    resolved.client().prompt()
                                            .system(system)
                                            .user(user)
                                            .options(OpenAiChatOptions.builder()
                                                    .model(resolved.modelKey())
                                                    .temperature(1.0)
                                                    .maxTokens(thisBudget))
                                            .call()
                                            .chatResponse(),
                            llmExecutor);
                    try {
                        ChatResponse resp = future.get(AI_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                        long pt = 0, ct = 0, tt = 0;
                        if (resp != null && resp.getMetadata() != null && resp.getMetadata().getUsage() != null) {
                            var u = resp.getMetadata().getUsage();
                            pt = u.getPromptTokens() != null ? u.getPromptTokens() : 0L;
                            ct = u.getCompletionTokens() != null ? u.getCompletionTokens() : 0L;
                            tt = u.getTotalTokens() != null ? u.getTotalTokens() : (pt + ct);
                        }
                        // 每次拿到上游响应都记账（含重试与抬额调用），保证用量统计真实
                        recordUsage(resolved, userId, pt, ct, tt, System.currentTimeMillis() - callStart);

                        String text = resp != null && resp.getResult() != null && resp.getResult().getOutput() != null
                                ? resp.getResult().getOutput().getText() : null;
                        if (text != null && !text.isBlank()) {
                            Map<String, Object> usageMap = new LinkedHashMap<>();
                            usageMap.put("prompt_tokens", pt);
                            usageMap.put("completion_tokens", ct);
                            usageMap.put("total_tokens", tt);
                            return new LlmResult(text.trim(), usageMap);
                        }
                        if (resp != null && resp.getResult() != null && resp.getResult().getMetadata() != null) {
                            finishReason = resp.getResult().getMetadata().getFinishReason();
                        }
                        // 空正文跳出 HTTP 重试环，走推理抬额判断（与 llm_client.py 一致）
                        gotEmptyContent = true;
                        break;
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                        future.cancel(true);
                        throw new RuntimeException("LLM 调用被中断");
                    } catch (Exception e) {
                        future.cancel(true);
                        if (attempt < AI_RETRIES) {
                            sleepQuietly(Math.min(1L << attempt, 8) * 1000L);
                        } else {
                            throw new RuntimeException("模型调用失败: " + rootMessage(e));
                        }
                    }
                }

                if (gotEmptyContent && !reasoningRetried && "length".equalsIgnoreCase(finishReason)
                        && budget < REASONING_RETRY_MAX_TOKENS) {
                    reasoningRetried = true;
                    budget = REASONING_RETRY_MAX_TOKENS;
                    continue;
                }
                throw new RuntimeException("模型返回内容为空（finish_reason=" + (finishReason != null ? finishReason : "未知")
                        + "，max_tokens=" + budget + "），可尝试切换其他对话模型");
            }
        } finally {
            aiSemaphore.release();
        }
    }

    private void recordUsage(Resolved resolved, Long userId, long pt, long ct, long tt, long durationMs) {
        usageService.record(new AiUsageService.RecordCmd(
                FEATURE_CODE, resolved.modelId(), resolved.modelName(), "", userId,
                pt, ct, tt, 1, durationMs));
    }

    // ---------- 文本规整（与 report_generator.py 对齐） ----------

    static String normalizeComment(String content) {
        String text = (content == null ? "" : content).strip();
        if (text.startsWith("```") && text.endsWith("```") && text.length() >= 6) {
            String[] lines = text.split("\n", -1);
            StringBuilder sb = new StringBuilder();
            for (int i = 1; i < lines.length - 1; i++) {
                if (sb.length() > 0) sb.append('\n');
                sb.append(lines[i]);
            }
            text = sb.toString().strip();
        }
        List<String> out = new ArrayList<>();
        for (String line : text.split("\n")) {
            String s = line.strip();
            if (s.isEmpty()) continue;
            out.add(s.startsWith(">") ? s : "> " + s);
        }
        return String.join("\n", out);
    }

    static String stripEchoedHeading(String content, String title) {
        List<String> lines = new ArrayList<>(List.of((content == null ? "" : content).strip().split("\n", -1)));
        while (!lines.isEmpty() && lines.get(0).isBlank()) lines.remove(0);
        if (!lines.isEmpty()) {
            Matcher m = HEADING_RE.matcher(lines.get(0));
            if (m.matches() && cleanTitle(m.group(1)).equals(cleanTitle(title))) {
                lines.remove(0);
            }
        }
        return String.join("\n", lines).strip();
    }

    private static String cleanTitle(String s) {
        return s == null ? "" : s.replaceAll("^[《》\\s]+|[《》\\s]+$", "");
    }

    private void notifyStates(Consumer<Map<String, Object>> onProgress,
                              Map<String, Map<String, Object>> states,
                              String status, String current, int done) {
        if (onProgress == null) return;
        List<Map<String, Object>> brief = new ArrayList<>();
        for (Chapters.Def def : Chapters.ALL) {
            Map<String, Object> st = states.get(def.key());
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("key", def.key());
            item.put("title", def.title());
            item.put("state", st.get("state"));
            brief.add(item);
        }
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("status", status);
        p.put("current_chapter", current);
        p.put("chapters", brief);
        p.put("progress", Map.of("done", done, "total", Chapters.ALL.size()));
        onProgress.accept(p);
    }

    private static Map<String, Object> sumUsages(List<Map<String, Object>> usages) {
        long pt = 0, ct = 0, tt = 0;
        for (Map<String, Object> u : usages) {
            if (u == null) continue;
            pt += toLong(asNum(u.get("prompt_tokens")));
            ct += toLong(asNum(u.get("completion_tokens")));
            tt += toLong(asNum(u.get("total_tokens")));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("prompt_tokens", pt);
        out.put("completion_tokens", ct);
        out.put("total_tokens", tt);
        return out;
    }

    private static Number asNum(Object o) {
        return o instanceof Number n ? n : 0;
    }

    private static long toLong(Number n) {
        return n != null ? n.longValue() : 0L;
    }

    private static Long toLongOrNull(Object o) {
        return o instanceof Number n ? n.longValue() : null;
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }

    private static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t
                && (t instanceof java.util.concurrent.ExecutionException
                || t instanceof java.util.concurrent.CompletionException
                || t.getMessage() == null || t.getMessage().isBlank())) {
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
                if (item instanceof Map<?, ?>) {
                    Map<String, Object> copy = new LinkedHashMap<>();
                    for (Map.Entry<?, ?> en : ((Map<?, ?>) item).entrySet()) {
                        if (en.getKey() != null) copy.put(String.valueOf(en.getKey()), en.getValue());
                    }
                    out.add(copy);
                }
            }
        }
        return out;
    }
}
