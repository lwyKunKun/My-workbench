package com.workbench.api.stock;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Supplier;

/**
 * 全维度数据聚合器 —— 从 a-stock-data-desktop aggregator.py 移植。
 * 并发抓取五个维度（虚拟线程），把散落各源的信息压成一份「个股全景快照」：
 * 前端详情页直接展示（零 token），也是后续 AI 报告的轻量数据底座。
 * 单源失败不拖垮整个快照（_safe 语义）。
 */
@Service
public class SnapshotService {

    private final TencentQuoteClient tencent;
    private final ValuationService valuation;
    private final EastmoneyClient eastmoney;

    public SnapshotService(TencentQuoteClient tencent,
                           ValuationService valuation,
                           EastmoneyClient eastmoney) {
        this.tencent = tencent;
        this.valuation = valuation;
        this.eastmoney = eastmoney;
    }

    /** 并发抓取全维度数据，返回个股全景快照。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> buildSnapshot(String code) {
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<Map<String, Map<String, Object>>> fQuote = pool.submit(() ->
                    safeQuote(code));
            Future<Map<String, Object>> fVal = pool.submit(() ->
                    safe("full_valuation", () -> valuation.fullValuation(code)));
            Future<Map<String, Object>> fFfMin = pool.submit(() ->
                    safe("fund_flow_minute", () -> eastmoney.fundFlowMinute(code)));
            Future<Map<String, Object>> fFfDay = pool.submit(() ->
                    safe("fund_flow_daily", () -> eastmoney.fundFlowDaily(code)));
            Future<Map<String, Object>> fConcept = pool.submit(() ->
                    safe("concept_blocks", () -> eastmoney.conceptBlocks(code)));

            Map<String, Map<String, Object>> quoteMap = fQuote.get();
            Map<String, Object> q = null;
            if (quoteMap != null && !quoteMap.containsKey("error")) {
                Object single = quoteMap.get(code);
                if (single == null && !quoteMap.isEmpty()) {
                    single = quoteMap.values().iterator().next();
                }
                if (single instanceof Map) {
                    q = (Map<String, Object>) single;
                }
            }

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("code", code);
            result.put("quote", q != null ? q : Map.of());
            result.put("valuation", fVal.get());
            result.put("fund_flow_minute", fFfMin.get());
            result.put("fund_flow_daily", fFfDay.get());
            result.put("concept", fConcept.get());
            return result;
        } catch (Exception e) {
            throw new RuntimeException("快照聚合失败: " + e.getMessage(), e);
        }
    }

    /** 行情子任务：返回 {code: quote}，失败返回 {error: ...}。 */
    private Map<String, Map<String, Object>> safeQuote(String code) {
        try {
            return tencent.quote(List.of(code));
        } catch (Exception e) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("error", "tencent_quote 失败: " + e.getMessage());
            return Map.of(code, err);
        }
    }

    /** 并发子任务的兜底：单个数据源失败不拖垮整个快照。 */
    private Map<String, Object> safe(String name, Supplier<Map<String, Object>> fn) {
        try {
            return fn.get();
        } catch (Exception e) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("error", name + " 失败: " + e.getMessage());
            return err;
        }
    }
}
