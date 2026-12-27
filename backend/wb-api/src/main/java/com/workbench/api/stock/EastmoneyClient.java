package com.workbench.api.stock;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 东方财富数据源 —— 从 a-stock-data-desktop eastmoney.py + sina.py 移植。
 * 资金流（分钟级/日级聚合）+ 板块归属；所有请求走 EmRateLimiter 限流防封。
 * 日级资金流主源东财，失败降级新浪备胎（不同域名、不同风控面）。
 */
@Component
public class EastmoneyClient {

    private static final Duration TIMEOUT = Duration.ofSeconds(15);

    private final EmRateLimiter limiter;
    private final StockCacheService cache;
    private final SinaClient sina;

    public EastmoneyClient(EmRateLimiter limiter, StockCacheService cache, SinaClient sina) {
        this.limiter = limiter;
        this.cache = cache;
        this.sina = sina;
    }

    /**
     * 个股当日分钟级资金流。
     * ⚠️ 东财 f52(主力净额) 是【当日累计值】，全天净流入 = 最后一个点的值，绝不能求和。
     * 返回 {points, main_net_total(元), main_net_total_wan, last, signal}；
     * 东财风控时返回 {available: false, note}（分钟级独家数据、无备用源）。
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> fundFlowMinute(String code) {
        String key = "fflow_min:" + code;
        Map<String, Object> cached = cache.get(key, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        if (cached != null) {
            return cached;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("secid", TickerUtil.emSecid(code));
        params.put("klt", "1");
        params.put("fields1", "f1,f2,f3,f7");
        params.put("fields2", "f51,f52,f53,f54,f55,f56,f57");
        Map<String, String> headers = emHeaders();

        JsonNode d;
        try {
            d = limiter.execute(() -> SimpleHttp.getJson(
                    SimpleHttp.withQuery("https://push2.eastmoney.com/api/qt/stock/fflow/kline/get", params),
                    headers, TIMEOUT));
        } catch (Exception e) {
            // 东财分钟资金流为独家数据、无备用源；住宅 IP 间歇风控属临时现象，返回友好提示
            Map<String, Object> unavailable = new LinkedHashMap<>();
            unavailable.put("available", false);
            unavailable.put("note", "分钟级资金流暂不可用（东财接口临时风控，稍后自动恢复）；"
                    + "日级资金流已走新浪备胎，见 daily 字段");
            return unavailable;
        }

        JsonNode klines = d.path("data").path("klines");
        double mainTotal = 0.0;
        Map<String, Object> last = null;
        int points = 0;
        if (klines.isArray()) {
            points = klines.size();
            for (JsonNode line : klines) {
                String[] p = line.asText().split(",");
                if (p.length >= 6) {
                    mainTotal = parseDouble(p[1]);          // 覆盖而非累加（累计值）
                    last = new LinkedHashMap<>();
                    last.put("time", p[0]);
                    last.put("main_net_cum", parseDouble(p[1]));
                    last.put("super_net_cum", parseDouble(p[5]));
                }
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("points", points);
        result.put("main_net_total", (double) Math.round(mainTotal));            // 元
        result.put("main_net_total_wan", Math.round(mainTotal / 1e4 * 10.0) / 10.0); // 万元
        result.put("last", last);
        result.put("signal", mainTotal > 0 ? "bullish" : "bearish");
        cache.set(key, result, Duration.ofSeconds(30));
        return result;
    }

    /**
     * 个股日级资金流，服务端聚合成 5/20/60 日。主源东财，失败降级新浪。
     * 返回 {source, windows: {"5d":主力净额, "20d":..., "60d":...}, trend, latest_date}
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> fundFlowDaily(String code) {
        String key = "fflow_day:" + code;
        Map<String, Object> cached = cache.get(key, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        if (cached != null) {
            return cached;
        }

        List<Map<String, Object>> daily = emFundFlowRaw(code);
        String source = "eastmoney";
        if (daily.isEmpty()) {
            // 降级：东财被封/返空 → 新浪备用源
            List<Map<String, Object>> backup = sina.fundFlowBackup(code, 60);
            daily = new ArrayList<>();
            for (Map<String, Object> x : backup) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("date", x.get("date"));
                row.put("main_net", x.get("net_amount"));
                daily.add(row);
            }
            source = "sina_backup";
        }
        Map<String, Object> result = new LinkedHashMap<>();
        if (daily.isEmpty()) {
            result.put("windows", Map.of());
            result.put("source", "none");
            result.put("note", "东财与新浪均未取到日级资金流（可能是 ETF 或网络波动）");
            return result;
        }

        Map<String, Object> windows = new LinkedHashMap<>();
        windows.put("5d", windowSum(daily, 5));
        windows.put("20d", windowSum(daily, 20));
        windows.put("60d", windowSum(daily, 60));
        windows.put("total_days", daily.size());

        double w5 = (Double) windows.get("5d");
        double w20 = (Double) windows.get("20d");
        String trend = w5 > 0 && w20 > 0 ? "流入" : w5 < 0 && w20 < 0 ? "流出" : "分歧";

        result.put("windows", windows);
        result.put("trend", trend);
        result.put("source", source);
        result.put("latest_date", daily.get(daily.size() - 1).get("date"));
        cache.set(key, result, cache.untilEod());
        return result;
    }

    /**
     * 个股所属板块/概念归属（东财 slist，一次拿全）。
     * 返回 {total, tags: [板块名...], boards: [{name, code, change_pct, lead_stock}]}
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> conceptBlocks(String code) {
        String key = "concept:" + code;
        Map<String, Object> cached = cache.get(key, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        if (cached != null) {
            return cached;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("fltt", "2");
        params.put("invt", "2");
        params.put("secid", TickerUtil.emMarketCode(code) + "." + code);
        params.put("spt", "3");
        params.put("pi", "0");
        params.put("pz", "200");
        params.put("po", "1");
        params.put("fields", "f12,f14,f3,f128");

        JsonNode d;
        try {
            d = limiter.execute(() -> SimpleHttp.getJson(
                    SimpleHttp.withQuery("https://push2.eastmoney.com/api/qt/slist/get", params),
                    emHeaders(), TIMEOUT));
        } catch (Exception e) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("error", "板块归属请求失败: " + e.getMessage());
            return err;
        }

        JsonNode diff = d.path("data").path("diff");
        List<Map<String, Object>> boards = new ArrayList<>();
        if (diff.isObject()) {
            diff.fields().forEachRemaining(en -> boards.add(board(en.getValue())));
        } else if (diff.isArray()) {
            for (JsonNode it : diff) {
                boards.add(board(it));
            }
        }
        List<String> tags = new ArrayList<>();
        for (Map<String, Object> b : boards) {
            tags.add((String) b.get("name"));
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("total", boards.size());
        result.put("tags", tags);
        result.put("boards", boards);
        cache.set(key, result, cache.untilEod());
        return result;
    }

    // ---------- 内部 ----------

    private Map<String, String> emHeaders() {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", SimpleHttp.UA);
        headers.put("Referer", "https://quote.eastmoney.com/");
        headers.put("Origin", "https://quote.eastmoney.com");
        return headers;
    }

    /** 东财日级资金流原始序列 [{date, main_net}]；失败/空返回 []。 */
    private List<Map<String, Object>> emFundFlowRaw(String code) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("secid", TickerUtil.emSecid(code));
        params.put("fields1", "f1,f2,f3,f7");
        params.put("fields2", "f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65");
        params.put("lmt", "120");
        JsonNode d;
        try {
            d = limiter.execute(() -> SimpleHttp.getJson(
                    SimpleHttp.withQuery("https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get", params),
                    emHeaders(), TIMEOUT));
        } catch (Exception e) {
            return List.of();
        }
        List<Map<String, Object>> daily = new ArrayList<>();
        JsonNode klines = d.path("data").path("klines");
        if (klines.isArray()) {
            for (JsonNode line : klines) {
                String[] p = line.asText().split(",");
                if (p.length >= 7) {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("date", p[0]);
                    row.put("main_net", p[1].equals("-") ? 0.0 : parseDouble(p[1]));
                    daily.add(row);
                }
            }
        }
        return daily;
    }

    private Map<String, Object> board(JsonNode it) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("name", it.path("f14").asText(""));
        b.put("code", it.path("f12").asText(""));
        b.put("change_pct", scalar(it.get("f3")));
        b.put("lead_stock", it.path("f128").asText(""));
        return b;
    }

    private static Object scalar(JsonNode n) {
        if (n == null || n.isNull()) {
            return null;
        }
        if (n.isNumber()) {
            return n.doubleValue();
        }
        if (n.isBoolean()) {
            return n.booleanValue();
        }
        return n.asText();
    }

    private static double windowSum(List<Map<String, Object>> daily, int n) {
        double sum = 0;
        int from = Math.max(0, daily.size() - n);
        for (int i = from; i < daily.size(); i++) {
            Object v = daily.get(i).get("main_net");
            if (v instanceof Number num) {
                sum += num.doubleValue();
            }
        }
        return (double) Math.round(sum);
    }

    private static double parseDouble(String s) {
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return 0.0;
        }
    }
}
