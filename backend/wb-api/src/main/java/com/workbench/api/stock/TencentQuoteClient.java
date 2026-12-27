package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import org.springframework.stereotype.Component;

import java.nio.charset.Charset;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 腾讯财经行情源 —— 从 a-stock-data-desktop tencent.py 1:1 移植。
 * HTTP GET，GBK 编码，~ 分隔字段，不封 IP，可放心高频调用。
 * 字段语义与桌面端完全一致（43=振幅、46=PB、僵尸报价检测）。
 */
@Component
public class TencentQuoteClient {

    private static final String TENCENT_URL = "https://qt.gtimg.cn/q=";
    private static final Charset GBK = Charset.forName("GBK");
    private static final Duration TIMEOUT = Duration.ofSeconds(10);
    private static final TypeReference<Map<String, Map<String, Object>>> QUOTE_TYPE =
            new TypeReference<>() {};

    private final StockCacheService cache;

    public TencentQuoteClient(StockCacheService cache) {
        this.cache = cache;
    }

    /**
     * 批量拉取腾讯实时行情。
     * codes: ["688017", "300476"]，也支持指数 ["000300"] 和 ETF ["510300"]，以及带 sh/sz/bj 前缀写法。
     * 返回 {原始code: {name, price, pe_ttm, pb, mcap_yi, ...}}。
     */
    public Map<String, Map<String, Object>> quote(List<String> codes) {
        String joined = String.join(",", codes);
        Map<String, Map<String, Object>> cached = cache.get("quote:" + joined, QUOTE_TYPE);
        if (cached != null) {
            return cached;
        }

        // 构造带市场前缀的查询键，并记录 key→原始入参 的映射
        Map<String, String> keyOf = new LinkedHashMap<>();
        List<String> prefixed = new ArrayList<>();
        for (String c : codes) {
            String low = c.toLowerCase().trim();
            String p = (low.startsWith("sh") || low.startsWith("sz") || low.startsWith("bj"))
                    ? low
                    : TickerUtil.getPrefix(low) + low;
            prefixed.add(p);
            keyOf.put(p, c);
        }

        String body = SimpleHttp.get(TENCENT_URL + String.join(",", prefixed),
                null, GBK, TIMEOUT);

        Map<String, Map<String, Object>> result = new LinkedHashMap<>();
        for (String line : body.split(";")) {
            Map<String, Object> parsed = parseLine(line, keyOf);
            if (parsed != null) {
                String code = (String) parsed.remove("__code__");
                result.put(code, parsed);
            }
        }
        cache.set("quote:" + joined, result, Duration.ofSeconds(30));
        return result;
    }

    /** 单行解析；返回含 __code__ 的字段 map，无法解析返回 null。 */
    private Map<String, Object> parseLine(String line, Map<String, String> keyOf) {
        String trimmed = line.trim();
        if (trimmed.isEmpty() || !trimmed.contains("=") || !trimmed.contains("\"")) {
            return null;
        }
        String keyPart = trimmed.split("=")[0];
        String key = keyPart.substring(keyPart.lastIndexOf('_') + 1);
        int s = trimmed.indexOf('"');
        int e = trimmed.lastIndexOf('"');
        if (s < 0 || e <= s) {
            return null;
        }
        String[] vals = trimmed.substring(s + 1, e).split("~");
        if (vals.length < 53) {
            return null;
        }

        String rawCode = keyOf.getOrDefault(key, key.substring(2));
        Map<String, Object> q = new LinkedHashMap<>();
        q.put("__code__", rawCode);
        q.put("name", vals[1]);
        q.put("price", f(vals, 3));
        q.put("last_close", f(vals, 4));
        q.put("open", f(vals, 5));
        q.put("change_amt", f(vals, 31));
        q.put("change_pct", f(vals, 32));
        q.put("high", f(vals, 33));
        q.put("low", f(vals, 34));
        q.put("amount_wan", f(vals, 37));      // 成交额(万)
        q.put("turnover_pct", f(vals, 38));    // 换手率%
        q.put("pe_ttm", f(vals, 39));
        q.put("amplitude_pct", f(vals, 43));   // ⚠️ 43=振幅%，不是 PB
        q.put("float_mcap_yi", f(vals, 44));   // 流通市值(亿)
        q.put("mcap_yi", f(vals, 45));         // 总市值(亿)
        q.put("pb", f(vals, 46));              // ⚠️ PB 在 46
        q.put("limit_up", f(vals, 47));
        q.put("limit_down", f(vals, 48));
        q.put("vol_ratio", f(vals, 49));
        q.put("pe_static", f(vals, 52));

        // 僵尸报价检测：成交量 0 且 现价==昨收 → 停牌/废码/未开盘
        double amountWan = (Double) q.get("amount_wan");
        double price = (Double) q.get("price");
        double lastClose = (Double) q.get("last_close");
        boolean stale = amountWan == 0 && price == lastClose && price > 0;
        q.put("is_stale", stale);
        if (stale) {
            String seg = key.length() >= 4 ? key.substring(2, 4) : "";
            if (seg.equals("43") || seg.equals("83") || seg.equals("87")) {
                q.put("stale_reason", "北交所老号段，多数已迁至 920xxx，请按名称反查现行代码");
            } else {
                q.put("stale_reason", "成交量为 0（停牌/未开盘/废码），报价非当日真实成交");
            }
        }
        return q;
    }

    private static double f(String[] vals, int i) {
        if (i >= vals.length || vals[i].isEmpty()) {
            return 0.0;
        }
        try {
            return Double.parseDouble(vals[i]);
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }
}
