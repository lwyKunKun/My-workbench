package com.workbench.api.stock;

import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.function.Supplier;

/**
 * 十二章全维度数据聚合器 —— 从 a-stock-data-desktop full_aggregator.py 移植。
 * 并发抓取 20 个数据任务（虚拟线程），单源失败不拖垮整份报告：
 * 失败的源记入 source_errors，并按 source_to_chapters 映射到受影响章节 errors。
 */
@Service
public class FullAggregatorService {

    private static final DateTimeFormatter NOW_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final Map<String, List<String>> SOURCE_TO_CHAPTERS = Map.ofEntries(
            Map.entry("quote", List.of("ch1_quote", "ch3_valuation")),
            Map.entry("eps", List.of("ch3_valuation")),
            Map.entry("profile", List.of("ch2_track")),
            Map.entry("concept", List.of("ch2_track", "ch6_sentiment")),
            Map.entry("board_quotes", List.of("ch1_quote", "ch2_track")),
            Map.entry("finance", List.of("ch3_valuation", "ch4_finance")),
            Map.entry("holders", List.of("ch5_chips")),
            Map.entry("margin", List.of("ch5_chips")),
            Map.entry("block_trades", List.of("ch5_chips")),
            Map.entry("dividends", List.of("ch5_chips")),
            Map.entry("fund_flow_minute", List.of("ch5_chips")),
            Map.entry("fund_flow_rows", List.of("ch5_chips")),
            Map.entry("fund_flow_rows_backup", List.of("ch5_chips")),
            Map.entry("dragon_tiger", List.of("ch5_chips")),
            Map.entry("sentiment", List.of("ch6_sentiment")),
            Map.entry("unlock", List.of("ch7_unlock")),
            Map.entry("reports", List.of("ch2_track", "ch3_valuation", "ch8_research")),
            Map.entry("announcements", List.of("ch2_track", "ch9_notice")),
            Map.entry("interaction", List.of("appx_a_interaction")),
            Map.entry("ths_hot", List.of("appx_b_hot")),
            Map.entry("em_hot_rank", List.of("appx_b_hot")),
            Map.entry("em_hot_concept", List.of("appx_b_hot"))
    );

    private final TencentQuoteClient tencent;
    private final ThsClient ths;
    private final EastmoneyClient eastmoney;
    private final EastmoneyExtClient ext;
    private final SinaClient sina;
    private final SinaFinanceClient sinaFinance;
    private final CninfoClient cninfo;
    private final ValuationService valuationService;

    public FullAggregatorService(TencentQuoteClient tencent,
                                 ThsClient ths,
                                 EastmoneyClient eastmoney,
                                 EastmoneyExtClient ext,
                                 SinaClient sina,
                                 SinaFinanceClient sinaFinance,
                                 CninfoClient cninfo,
                                 ValuationService valuationService) {
        this.tencent = tencent;
        this.ths = ths;
        this.eastmoney = eastmoney;
        this.ext = ext;
        this.sina = sina;
        this.sinaFinance = sinaFinance;
        this.cninfo = cninfo;
        this.valuationService = valuationService;
    }

    /** 聚合十二章所需数据，进度回调收到 {status, current_chapter, progress}。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> buildFullSnapshot(String code, Consumer<Map<String, Object>> onProgress) {
        String today = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd"));
        Map<String, Supplier<Object>> jobs = new LinkedHashMap<>();
        jobs.put("quote", () -> tencent.quote(List.of(code)));
        jobs.put("eps", () -> ths.thsEpsForecast(code));
        jobs.put("fund_flow_minute", () -> eastmoney.fundFlowMinute(code));
        jobs.put("fund_flow_rows", () -> ext.stockFundFlow120d(code));
        jobs.put("concept", () -> eastmoney.conceptBlocks(code));
        jobs.put("profile", () -> ext.stockInfo(code));
        jobs.put("finance", () -> sinaFinance.buildFinancialSummary(code));
        jobs.put("holders", () -> ext.holderNumChange(code, 8));
        jobs.put("margin", () -> ext.marginTrading(code, 10));
        jobs.put("block_trades", () -> ext.blockTrade(code, 20));
        jobs.put("dividends", () -> ext.dividendHistory(code, 5));
        jobs.put("dragon_tiger", () -> ext.dragonTigerBoard(code, today, 60));
        jobs.put("unlock", () -> ext.lockupExpiry(code, today, 180));
        jobs.put("reports", () -> ext.reports(code, 1));
        jobs.put("announcements", () -> cninfo.announcements(code, 30));
        jobs.put("sentiment", () -> ext.limitUpSentiment(""));
        jobs.put("interaction", () -> cninfo.investorInteraction(code, 15));
        jobs.put("ths_hot", () -> ths.thsHotList("hour"));
        jobs.put("em_hot_rank", () -> ext.emHotRank(100));
        jobs.put("em_hot_concept", () -> ext.emHotConcept(code));

        Map<String, Object> results = new ConcurrentHashMap<>();
        Map<String, String> sourceErrors = Collections.synchronizedMap(new LinkedHashMap<>());
        AtomicInteger completed = new AtomicInteger(0);

        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            Map<String, Future<?>> futures = new LinkedHashMap<>();
            for (Map.Entry<String, Supplier<Object>> en : jobs.entrySet()) {
                String name = en.getKey();
                Supplier<Object> fn = en.getValue();
                futures.put(name, pool.submit(() -> {
                    try {
                        Object value = fn.get();
                        String err = extractError(value);
                        if (err != null) {
                            sourceErrors.put(name, err);
                        } else if (value != null) {
                            results.put(name, value);
                        }
                    } catch (Exception e) {
                        sourceErrors.put(name, fnName(name) + " 失败: " + rootMessage(e));
                    }
                    int done = completed.incrementAndGet();
                    if (onProgress != null) {
                        Map<String, Object> patch = new LinkedHashMap<>();
                        patch.put("status", "aggregating");
                        patch.put("current_chapter", "数据源：" + name + "（" + done + "/" + jobs.size() + "）");
                        onProgress.accept(patch);
                    }
                }));
            }
            for (Future<?> f : futures.values()) {
                f.get();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("聚合任务被中断", e);
        } catch (Exception e) {
            throw new RuntimeException("聚合任务异常: " + rootMessage(e), e);
        }

        Map<String, Map<String, Object>> quoteMap = (Map<String, Map<String, Object>>) results.get("quote");
        Map<String, Object> quote = quoteMap != null ? quoteMap.getOrDefault(code, Map.of()) : Map.of();
        Map<String, Object> eps = asMap(results.get("eps"));
        Map<String, Object> valuation = valuationService.valuationFromInputs(code, quote, eps);
        Map<String, Object> profile = new LinkedHashMap<>(asMap(results.get("profile")));
        Map<String, Object> reportsMap = results.get("reports") != null ? asMap(results.get("reports"))
                : defaultReports();
        List<Map<String, Object>> reportItems = asList(reportsMap.get("items"));
        profile.putIfAbsent("code", code);
        profile.putIfAbsent("name", quote.getOrDefault("name", code));
        if (profile.get("industry") == null || String.valueOf(profile.get("industry")).isEmpty()) {
            String ind = reportItems.stream()
                    .map(r -> r.get("industry"))
                    .filter(v -> v != null && !String.valueOf(v).isEmpty())
                    .map(String::valueOf)
                    .findFirst()
                    .orElse("");
            profile.put("industry", ind);
        }
        String name = String.valueOf(profile.getOrDefault("name",
                quote.getOrDefault("name", code)));

        Map<String, Object> concept = asMap(results.get("concept"));
        List<Map<String, Object>> boards = asList(concept.get("boards")).stream()
                .limit(12).toList();

        List<Map<String, Object>> boardData = new ArrayList<>();
        try {
            List<String> codes = boards.stream()
                    .map(b -> String.valueOf(b.getOrDefault("code", ""))).toList();
            boardData = ext.boardQuotes(codes);
        } catch (Exception e) {
            sourceErrors.put("board_quotes", "board_quotes 失败: " + rootMessage(e));
        }
        Map<String, Map<String, Object>> boardByCode = new LinkedHashMap<>();
        for (Map<String, Object> row : boardData) {
            boardByCode.put(String.valueOf(row.get("code")), row);
        }
        List<Map<String, Object>> normalizedBoards = new ArrayList<>();
        for (Map<String, Object> board : boards) {
            Map<String, Object> merged = new LinkedHashMap<>(board);
            Map<String, Object> extra = boardByCode.get(String.valueOf(board.get("code")));
            if (extra != null) {
                merged.putAll(extra);
            }
            normalizedBoards.add(merged);
        }

        Map<String, Object> finance = asMap(results.get("finance"));
        List<Map<String, Object>> fundRowsAll = asList(results.get("fund_flow_rows"));
        List<Map<String, Object>> fundRows = tail(fundRowsAll, 20);
        String fundSource = "eastmoney";
        if (fundRows.isEmpty()) {
            try {
                List<Map<String, Object>> backup = sina.fundFlowBackup(code, 20);
                List<Map<String, Object>> mapped = new ArrayList<>();
                for (Map<String, Object> row : tail(backup, 20)) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("date", row.get("date"));
                    m.put("main_net", row.getOrDefault("net_amount", 0));
                    mapped.add(m);
                }
                fundRows = mapped;
                if (!fundRows.isEmpty()) {
                    fundSource = "sina_backup";
                } else {
                    sourceErrors.put("fund_flow_rows_backup", "fund_flow_backup 无数据（东财与新浪均未取到资金流）");
                    fundSource = "none";
                }
            } catch (Exception e) {
                sourceErrors.put("fund_flow_rows_backup", "fund_flow_backup 失败: " + rootMessage(e));
                fundSource = "none";
            }
        }
        Map<String, Object> windows = windowSums(fundRows);

        Map<String, Object> sentiment = asMap(results.get("sentiment"));
        String industry = String.valueOf(profile.getOrDefault("industry", ""));
        List<Map<String, Object>> sameIndustry = new ArrayList<>();
        for (String[] pair : new String[][]{{"涨停", "zt_pool"}, {"炸板", "zb_pool"}, {"跌停", "dt_pool"}}) {
            for (Map<String, Object> row : asList(sentiment.get(pair[1]))) {
                if (!industry.isEmpty() && industry.equals(String.valueOf(row.get("industry")))) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("code", row.get("code"));
                    m.put("name", row.get("name"));
                    m.put("status", pair[0]);
                    m.put("industry", row.get("industry"));
                    m.put("pct", row.get("pct"));
                    sameIndustry.add(m);
                }
            }
        }

        List<Map<String, Object>> announcements = results.get("announcements") != null
                ? asList(results.get("announcements")) : List.of();
        List<Map<String, Object>> thsHotRows = results.get("ths_hot") != null
                ? asList(results.get("ths_hot")) : List.of();
        List<Map<String, Object>> emHotRows = results.get("em_hot_rank") != null
                ? asList(results.get("em_hot_rank")) : List.of();

        Map<String, Object> chapters = new LinkedHashMap<>();
        chapters.put("ch1_quote", mapOf(
                "quote", quote,
                "boards", normalizedBoards.subList(0, Math.min(6, normalizedBoards.size()))));

        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("reports", reportItems.subList(0, Math.min(5, reportItems.size())));
        evidence.put("announcements", announcements.subList(0, Math.min(8, announcements.size())));
        List<String> conceptTags = new ArrayList<>();
        for (Object tag : listOf(concept.get("tags"))) {
            if (tag != null) {
                conceptTags.add(String.valueOf(tag));
            }
        }
        chapters.put("ch2_track", mapOf(
                "profile", profile,
                "concept_tags", conceptTags.subList(0, Math.min(12, conceptTags.size())),
                "boards", normalizedBoards,
                "evidence", evidence));

        chapters.put("ch3_valuation", mapOf(
                "valuation", valuation != null ? valuation : Map.of(),
                "eps", results.getOrDefault("eps", Map.of()),
                "institution_forecasts", reportItems.subList(0, Math.min(10, reportItems.size())),
                "latest_quarter", finance.getOrDefault("latest_quarter", Map.of())));

        chapters.put("ch4_finance", finance);

        chapters.put("ch5_chips", mapOf(
                "holders", limitList(results.get("holders"), 8),
                "margin", limitList(results.get("margin"), 10),
                "block_trades", limitList(results.get("block_trades"), 20),
                "dividends", limitList(results.get("dividends"), 5),
                "fund_flow_minute", results.getOrDefault("fund_flow_minute", Map.of()),
                "fund_flow_rows", fundRows,
                "fund_flow_windows", windows,
                "fund_flow_source", fundSource,
                "dragon_tiger", results.getOrDefault("dragon_tiger", Map.of())));

        Map<String, Object> marketSentiment = new LinkedHashMap<>();
        for (Map.Entry<String, Object> en : sentiment.entrySet()) {
            if (!en.getKey().endsWith("_pool")) {
                marketSentiment.put(en.getKey(), en.getValue());
            }
        }
        chapters.put("ch6_sentiment", mapOf(
                "market", marketSentiment,
                "board_stocks", sameIndustry.subList(0, Math.min(30, sameIndustry.size())),
                "industry", industry));

        chapters.put("ch7_unlock", results.getOrDefault("unlock",
                mapOf("history", List.of(), "upcoming", List.of())));
        chapters.put("ch8_research", reportsMap);
        chapters.put("ch9_notice", mapOf("items",
                announcements.subList(0, Math.min(30, announcements.size()))));
        chapters.put("ch10_summary", new LinkedHashMap<String, Object>());

        chapters.put("appx_a_interaction", results.getOrDefault("interaction",
                mapOf("items", List.of())));

        Map<String, Object> appxB = new LinkedHashMap<>();
        appxB.put("ths_item", findFirst(thsHotRows, code));
        appxB.put("ths_top", thsHotRows.subList(0, Math.min(10, thsHotRows.size())));
        appxB.put("em_item", findFirst(emHotRows, code));
        appxB.put("concepts", results.getOrDefault("em_hot_concept", List.of()));
        chapters.put("appx_b_hot", appxB);

        Map<String, List<String>> chapterErrors = new LinkedHashMap<>();
        for (Map.Entry<String, String> en : sourceErrors.entrySet()) {
            List<String> targets = SOURCE_TO_CHAPTERS.getOrDefault(en.getKey(), List.of(en.getKey()));
            for (String ch : targets) {
                chapterErrors.computeIfAbsent(ch, k -> new ArrayList<>()).add(en.getValue());
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("code", code);
        result.put("name", name);
        result.put("chapters", chapters);
        result.put("errors", chapterErrors);
        result.put("source_errors", sourceErrors);
        result.put("fetched_at", LocalDateTime.now().format(NOW_FMT));
        return result;
    }

    // ---------- 内部工具 ----------

    private Map<String, Object> windowSums(List<Map<String, Object>> rows) {
        Map<String, Object> w = new LinkedHashMap<>();
        w.put("5d", sumLast(rows, 5));
        w.put("10d", sumLast(rows, 10));
        w.put("20d", sumLast(rows, 20));
        w.put("total_days", rows.size());
        return w;
    }

    private double sumLast(List<Map<String, Object>> rows, int days) {
        double sum = 0;
        int from = Math.max(0, rows.size() - days);
        for (int i = from; i < rows.size(); i++) {
            Object v = rows.get(i).get("main_net");
            if (v instanceof Number n) {
                sum += n.doubleValue();
            }
        }
        return Math.round(sum);
    }

    private static String extractError(Object value) {
        if (value instanceof Map<?, ?> m) {
            Object err = m.get("error");
            if (err != null) {
                Object note = m.get("note");
                return String.valueOf(err);
            }
            Object available = m.get("available");
            if (Boolean.FALSE.equals(available)) {
                Object msg = m.get("error") != null ? m.get("error") : m.get("note");
                return msg != null ? String.valueOf(msg) : "数据暂不可用";
            }
        }
        return null;
    }

    private static String fnName(String name) {
        return switch (name) {
            case "quote" -> "tencent_quote";
            case "eps" -> "ths_eps_forecast";
            case "profile" -> "eastmoney_stock_info";
            case "finance" -> "build_financial_summary";
            case "holders" -> "holder_num_change";
            case "margin" -> "margin_trading";
            case "block_trades" -> "block_trade";
            case "dividends" -> "dividend_history";
            case "dragon_tiger" -> "dragon_tiger_records";
            case "unlock" -> "lockup_expiry";
            case "reports" -> "eastmoney_reports";
            case "announcements" -> "cninfo_announcements";
            case "sentiment" -> "limit_up_sentiment";
            case "interaction" -> "investor_interaction";
            case "ths_hot" -> "ths_hot_list";
            case "em_hot_rank" -> "em_hot_rank";
            case "em_hot_concept" -> "em_hot_concept";
            default -> name;
        };
    }

    private static Map<String, Object> defaultReports() {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("total", 0);
        r.put("rating_distribution", Map.of());
        r.put("items", List.of());
        return r;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map<?, ?> m ? (Map<String, Object>) m : new LinkedHashMap<>();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asList(Object v) {
        if (v instanceof List<?> list) {
            List<Map<String, Object>> out = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof Map<?, ?> m) {
                    out.add((Map<String, Object>) m);
                }
            }
            return out;
        }
        return List.of();
    }

    private static List<Object> listOf(Object v) {
        return v instanceof List<?> l ? new ArrayList<>(l) : List.of();
    }

    private static List<Map<String, Object>> limitList(Object v, int n) {
        List<Map<String, Object>> all = asList(v);
        return all.subList(0, Math.min(n, all.size()));
    }

    private static List<Map<String, Object>> tail(List<Map<String, Object>> list, int n) {
        return list.subList(Math.max(0, list.size() - n), list.size());
    }

    private static Map<String, Object> findFirst(List<Map<String, Object>> rows, String code) {
        for (Map<String, Object> row : rows) {
            if (row.get("code") != null && code.equals(String.valueOf(row.get("code")))) {
                return row;
            }
        }
        return null;
    }

    private static Map<String, Object> mapOf(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t) {
            t = t.getCause();
        }
        return t.getMessage();
    }
}
