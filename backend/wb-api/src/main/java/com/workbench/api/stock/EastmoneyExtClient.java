package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * 东方财富全维度扩展数据源 —— 从 a-stock-data-desktop eastmoney_ext.py 移植。
 * 所有 eastmoney.com 请求走 EmRateLimiter 限流防封；缓存按日级/分钟级分 TTL。
 */
@Component
public class EastmoneyExtClient {

    private static final Logger log = LoggerFactory.getLogger(EastmoneyExtClient.class);

    private static final String DATACENTER_URL = "https://datacenter-web.eastmoney.com/api/data/v1/get";
    private static final String REPORT_API = "https://reportapi.eastmoney.com/report/list";
    private static final String ZT_UT = "7eea3edcaed734bea9cbfc24409ed989";
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final Duration TIMEOUT_LONG = Duration.ofSeconds(30);
    private static final DateTimeFormatter DAY_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter YMD_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<Map<String, Object>>> LIST_TYPE = new TypeReference<>() {};

    private final EmRateLimiter limiter;
    private final StockCacheService cache;
    private final TencentQuoteClient tencent;

    public EastmoneyExtClient(EmRateLimiter limiter, StockCacheService cache,
                              TencentQuoteClient tencent) {
        this.limiter = limiter;
        this.cache = cache;
        this.tencent = tencent;
    }

    /** 个股基本面（行业/总股本/流通股本/市值/上市日期）。 */
    public Map<String, Object> stockInfo(String code) {
        String norm = TickerUtil.normTicker(code, true);
        Map<String, Object> cached = cache.get("stock_info:" + norm, MAP_TYPE);
        if (cached != null) {
            return cached;
        }
        try {
            Map<String, Object> result = stockInfoPrimary(norm);
            cache.set("stock_info:" + norm, result, cache.untilEod());
            return result;
        } catch (Exception primaryEx) {
            // 备胎降级：push2 的 /api/qt/stock/get 被东财按路径掐断（EOF/挂起）时，
            // 改走 datacenter F10 公司概况 + 腾讯行情拼出等价字段（不同域名与路径，不受同一 WAF 规则影响）
            try {
                Map<String, Object> result = stockInfoFallback(norm);
                log.warn("stockInfo 主接口失败，已走备胎(datacenter F10+腾讯) {}：{}",
                        norm, primaryEx.getClass().getSimpleName());
                cache.set("stock_info:" + norm, result, cache.untilEod());
                return result;
            } catch (Exception fallbackEx) {
                log.warn("stockInfo 备胎也失败 {}: {}", norm, fallbackEx.getMessage());
                throw primaryEx;
            }
        }
    }

    /** 主路：push2 行情接口（被东财 WAF 按路径限流时抛异常）。 */
    private Map<String, Object> stockInfoPrimary(String norm) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("fltt", "2");
        params.put("invt", "2");
        params.put("fields", "f57,f58,f84,f85,f127,f116,f117,f189,f43");
        params.put("secid", TickerUtil.emSecid(norm));
        JsonNode resp = emGet("https://push2.eastmoney.com/api/qt/stock/get", params, null, Duration.ofSeconds(10));
        JsonNode data = resp.path("data");
        if (!data.isObject()) {
            throw new RuntimeException("东财个股基本面返回结构缺少 data");
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("code", data.path("f57").asText(norm));
        result.put("name", data.path("f58").asText(""));
        result.put("industry", data.path("f127").asText(""));
        result.put("total_shares", data.path("f84").asDouble(0));
        result.put("float_shares", data.path("f85").asDouble(0));
        result.put("mcap", data.path("f116").asDouble(0));
        result.put("float_mcap", data.path("f117").asDouble(0));
        result.put("list_date", data.path("f189").asText(""));
        result.put("price", data.path("f43").asDouble(0));
        return result;
    }

    /** 备胎：datacenter F10 公司概况（名称/行业/上市日期）+ 腾讯行情（现价/市值，反推股本）。 */
    private Map<String, Object> stockInfoFallback(String norm) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("reportName", "RPT_F10_BASIC_ORGINFO");
        params.put("columns", "ALL");
        params.put("filter", String.format("(SECURITY_CODE=\"%s\")", norm));
        params.put("pageNumber", "1");
        params.put("pageSize", "1");
        JsonNode resp = emGet(DATACENTER_URL, params, null, TIMEOUT);
        JsonNode row = resp.path("result").path("data").path(0);
        if (!row.isObject()) {
            throw new RuntimeException("F10 备胎未返回 " + norm + " 的公司概况");
        }

        Map<String, Object> r = new LinkedHashMap<>();
        r.put("code", norm);
        r.put("name", row.path("SECURITY_NAME_ABBR").asText(""));
        String industry = row.path("EM2016").asText("");
        if (industry.isEmpty()) industry = row.path("BOARD_NAME_LEVEL").asText("");
        r.put("industry", industry);
        String listing = row.path("LISTING_DATE").asText("");
        r.put("list_date", listing.length() >= 10 ? listing.substring(0, 10) : listing);

        // 股本/市值：F10 无此字段，用腾讯行情的 总市值/流通市值(亿) 与现价反推（腾讯为独立域名，不受东财 WAF 影响）
        try {
            Map<String, Map<String, Object>> q = tencent.quote(List.of(norm));
            Map<String, Object> one = q.get(norm) != null ? q.get(norm)
                    : (q.isEmpty() ? null : q.values().iterator().next());
            if (one != null) {
                double price = numObj(one.get("price"));
                double mcapYi = numObj(one.get("mcap_yi"));
                double floatYi = numObj(one.get("float_mcap_yi"));
                r.put("price", price);
                r.put("mcap", mcapYi * 1e8);
                r.put("float_mcap", floatYi * 1e8);
                r.put("total_shares", price > 0 ? mcapYi * 1e8 / price : 0.0);
                r.put("float_shares", price > 0 ? floatYi * 1e8 / price : 0.0);
            }
        } catch (Exception e) {
            log.warn("stockInfo 备胎取腾讯行情失败 {}：{}", norm, e.getClass().getSimpleName());
        }
        return r;
    }

    private static double numObj(Object v) {
        return v instanceof Number n ? n.doubleValue() : 0.0;
    }

    /** 个股研报列表 + 评级分布。 */
    public Map<String, Object> reports(String code, int maxPages) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "research_reports:" + norm + ":" + maxPages;
        Map<String, Object> cached = cache.get(key, MAP_TYPE);
        if (cached != null) {
            return cached;
        }
        List<Map<String, Object>> items = new ArrayList<>();
        Map<String, Integer> ratings = new LinkedHashMap<>();
        int total = 0;
        for (int page = 1; page <= maxPages; page++) {
            Map<String, String> params = new LinkedHashMap<>();
            params.put("industryCode", "*");
            params.put("pageSize", "100");
            params.put("industry", "*");
            params.put("rating", "*");
            params.put("ratingChange", "*");
            params.put("beginTime", "2000-01-01");
            params.put("endTime", "2030-01-01");
            params.put("pageNo", String.valueOf(page));
            params.put("qType", "0");
            params.put("orgCode", "");
            params.put("code", norm);
            params.put("rcode", "");
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Referer", "https://data.eastmoney.com/");
            JsonNode payload = emGet(REPORT_API, params, headers, TIMEOUT_LONG);
            if (!payload.has("data")) {
                throw new RuntimeException("东财研报返回结构缺少 data");
            }
            JsonNode rows = payload.path("data");
            List<JsonNode> rowList = new ArrayList<>();
            if (rows.isArray()) {
                rows.forEach(rowList::add);
            }
            total = payload.path("hits").isInt() || payload.path("hits").isLong() || payload.path("hits").isDouble()
                    ? payload.path("hits").asInt()
                    : (payload.path("TotalCount").isNumber() ? payload.path("TotalCount").asInt() : rowList.size());
            for (JsonNode row : rowList) {
                Map<String, Object> item = new LinkedHashMap<>();
                String date = row.path("publishDate").asText("");
                item.put("date", date.length() >= 10 ? date.substring(0, 10) : date);
                item.put("org", row.path("orgSName").asText(""));
                item.put("title", row.path("title").asText(""));
                String rating = row.path("emRatingName").asText("");
                item.put("rating", rating);
                item.put("eps_cur", SimpleHttp.jsonScalar(row.get("predictThisYearEps")));
                item.put("eps_next", SimpleHttp.jsonScalar(row.get("predictNextYearEps")));
                item.put("eps_next2", SimpleHttp.jsonScalar(row.get("predictNextTwoYearEps")));
                item.put("industry", row.path("indvInduName").asText(""));
                items.add(item);
                if (!rating.isEmpty()) {
                    ratings.merge(rating, 1, Integer::sum);
                }
            }
            int totalPage = payload.path("TotalPage").asInt(1);
            if (rowList.isEmpty() || page >= totalPage) {
                break;
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("total", total);
        result.put("rating_distribution", ratings);
        result.put("items", items);
        cache.set(key, result, cache.untilEod());
        return result;
    }

    /** 龙虎榜记录（回溯 lookBack 天）。 */
    public List<Map<String, Object>> dragonTiger(String code, String tradeDate, int lookBack) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "dragon_tiger:" + norm + ":" + tradeDate + ":" + lookBack;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        String start = LocalDate.parse(tradeDate, DAY_FMT).minusDays(lookBack).format(DAY_FMT);
        List<JsonNode> data = datacenter(
                "RPT_DAILYBILLBOARD_DETAILSNEW",
                String.format("(TRADE_DATE>='%s')(TRADE_DATE<='%s')(SECURITY_CODE=\"%s\")", start, tradeDate, norm),
                50, "TRADE_DATE", "-1");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode row : data) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("TRADE_DATE").asText("")));
            m.put("reason", row.path("EXPLANATION").asText(""));
            m.put("net_buy_wan", SimpleHttp.round(row.path("BILLBOARD_NET_AMT").asDouble(0) / 10000.0, 1));
            m.put("turnover_pct", SimpleHttp.round(row.path("TURNOVERRATE").asDouble(0), 2));
            rows.add(m);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 限售解禁（历史 + 未来 forwardDays 天）。 */
    public Map<String, Object> lockupExpiry(String code, String tradeDate, int forwardDays) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "lockup:" + norm + ":" + tradeDate + ":" + forwardDays;
        Map<String, Object> cached = cache.get(key, MAP_TYPE);
        if (cached != null) {
            return cached;
        }
        String end = LocalDate.parse(tradeDate, DAY_FMT).plusDays(forwardDays).format(DAY_FMT);
        List<JsonNode> historyData = datacenter("RPT_LIFT_STAGE",
                String.format("(SECURITY_CODE=\"%s\")", norm), 15, "FREE_DATE", "-1");
        List<JsonNode> upcomingData = datacenter("RPT_LIFT_STAGE",
                String.format("(SECURITY_CODE=\"%s\")(FREE_DATE>='%s')(FREE_DATE<='%s')", norm, tradeDate, end),
                20, "FREE_DATE", "1");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("history", normalizeLockup(historyData));
        result.put("upcoming", normalizeLockup(upcomingData));
        cache.set(key, result, cache.untilEod());
        return result;
    }

    /** 融资融券。 */
    public List<Map<String, Object>> marginTrading(String code, int pageSize) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "margin:" + norm + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        List<JsonNode> data = datacenter("RPTA_WEB_RZRQ_GGMX",
                String.format("(SCODE=\"%s\")", norm), pageSize, "DATE", "-1");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode row : data) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("DATE").asText("")));
            m.put("rzye", num0(row.get("RZYE")));
            m.put("rzmre", num0(row.get("RZMRE")));
            m.put("rzche", num0(row.get("RZCHE")));
            m.put("rqye", num0(row.get("RQYE")));
            m.put("rqmcl", num0(row.get("RQMCL")));
            m.put("rqchl", num0(row.get("RQCHL")));
            m.put("rzrqye", num0(row.get("RZRQYE")));
            rows.add(m);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 大宗交易。 */
    public List<Map<String, Object>> blockTrade(String code, int pageSize) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "block_trade:" + norm + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        List<JsonNode> data = datacenter("RPT_DATA_BLOCKTRADE",
                String.format("(SECURITY_CODE=\"%s\")", norm), pageSize, "TRADE_DATE", "-1");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode row : data) {
            double close = row.path("CLOSE_PRICE").asDouble(0);
            double price = row.path("DEAL_PRICE").asDouble(0);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("TRADE_DATE").asText("")));
            m.put("price", price);
            m.put("close", close);
            m.put("premium_pct", close != 0 ? SimpleHttp.round((price / close - 1) * 100, 2) : null);
            m.put("vol", num0(row.get("DEAL_VOLUME")));
            m.put("amount", num0(row.get("DEAL_AMT")));
            m.put("buyer", row.path("BUYER_NAME").asText(""));
            m.put("seller", row.path("SELLER_NAME").asText(""));
            rows.add(m);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 股东户数变化（v3.11.4 #75：RPT_HOLDERNUM_DET 多期含非季末披露；户均持股 AVG_HOLD_NUM 可空）。 */
    public List<Map<String, Object>> holderNumChange(String code, int pageSize) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "holder_number:" + norm + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        List<JsonNode> data = datacenter("RPT_HOLDERNUM_DET",
                String.format("(SECURITY_CODE=\"%s\")", norm), pageSize, "END_DATE", "-1");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode row : data) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("END_DATE").asText("")));
            m.put("holder_num", num0(row.get("HOLDER_NUM")));
            m.put("change_num", num0(row.get("HOLDER_NUM_CHANGE")));
            m.put("change_ratio", num0(row.get("HOLDER_NUM_RATIO")));
            // 户均持股：DET 表为 AVG_HOLD_NUM，未披露时保持 null（上游语义）
            m.put("avg_shares", SimpleHttp.numOrNull(row.get("AVG_HOLD_NUM")));
            rows.add(m);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 分红历史（v3.11.4 #74：PRETAX_BONUS_RMB 为每10股口径，bonus_rmb 输出每股；转增改 IT_RATIO）。 */
    public List<Map<String, Object>> dividendHistory(String code, int pageSize) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "dividend:" + norm + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        List<JsonNode> data = datacenter("RPT_SHAREBONUS_DET",
                String.format("(SECURITY_CODE=\"%s\")", norm), pageSize, "EX_DIVIDEND_DATE", "-1");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode row : data) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("EX_DIVIDEND_DATE").asText("")));
            // 东财 PRETAX_BONUS_RMB 按每10股披露 → 输出每股；显式空为 null（字段缺失回退 0，对齐上游 get(key,0)）
            JsonNode cash = row.get("PRETAX_BONUS_RMB");
            if (cash == null) {
                m.put("bonus_rmb", 0);
            } else if (cash.isNull()) {
                m.put("bonus_rmb", null);
            } else {
                m.put("bonus_rmb", cash.decimalValue().divide(java.math.BigDecimal.TEN));
            }
            m.put("transfer_ratio", num0(row.get("IT_RATIO")));
            m.put("bonus_ratio", num0(row.get("BONUS_RATIO")));
            m.put("plan", row.path("ASSIGN_PROGRESS").asText(""));
            rows.add(m);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 近 120 日资金流逐日明细（主力/超大/大/中/小单）。 */
    public List<Map<String, Object>> stockFundFlow120d(String code) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "fund_flow_rows:" + norm;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("secid", TickerUtil.emSecid(norm));
        params.put("fields1", "f1,f2,f3,f7");
        params.put("fields2", "f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65");
        params.put("lmt", "120");
        Map<String, String> headers = quoteHeaders();
        JsonNode payload = emGet("https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get",
                params, headers, TIMEOUT);
        if (!payload.has("data")) {
            throw new RuntimeException("东财日级资金流返回结构缺少 data");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode line : payload.path("data").path("klines")) {
            String[] parts = line.asText().split(",");
            if (parts.length >= 6) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("date", parts[0]);
                m.put("main_net", numStr(parts[1]));
                m.put("small_net", numStr(parts[2]));
                m.put("mid_net", numStr(parts[3]));
                m.put("large_net", numStr(parts[4]));
                m.put("super_net", numStr(parts[5]));
                rows.add(m);
            }
        }
        cache.set(key, rows, Duration.ofSeconds(900));
        return rows;
    }

    /** 板块行情（BK 码批量，自动补 90. 市场前缀）。 */
    public List<Map<String, Object>> boardQuotes(List<String> bkCodes) {
        List<String> codes = new ArrayList<>();
        for (String c : bkCodes) {
            if (c != null && !c.isEmpty()) {
                codes.add(c);
            }
        }
        if (codes.isEmpty()) {
            return List.of();
        }
        String key = "board_quotes:" + String.join(",", codes);
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("fltt", "2");
        params.put("invt", "2");
        params.put("fields", "f12,f14,f3,f128");
        params.put("secids", codes.stream().map(c -> "90." + c).reduce((a, b) -> a + "," + b).orElse(""));
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Referer", "https://quote.eastmoney.com/");
        JsonNode resp = emGet("https://push2.eastmoney.com/api/qt/ulist.np/get", params, headers, TIMEOUT);
        JsonNode data = resp.path("data");
        if (!data.isObject()) {
            throw new RuntimeException("东财板块行情返回结构缺少 data");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        JsonNode diff = data.path("diff");
        if (diff.isObject()) {
            diff.elements().forEachRemaining(e -> rows.add(boardQuoteRow(e)));
        } else if (diff.isArray()) {
            diff.forEach(e -> rows.add(boardQuoteRow(e)));
        }
        cache.set(key, rows, Duration.ofSeconds(300));
        return rows;
    }

    /** 全市场涨跌停情绪（自动回溯最近有数据的交易日，最多往前找 8 天）。 */
    public Map<String, Object> limitUpSentiment(String date) {
        String key = "sentiment:" + (date == null ? "" : date);
        Map<String, Object> cached = cache.get(key, MAP_TYPE);
        if (cached != null) {
            return cached;
        }
        String actual = "";
        List<Map<String, Object>> zt;
        if (date != null && !date.isEmpty()) {
            actual = date.replace("-", "");
            zt = ztPool(actual);
        } else {
            zt = new ArrayList<>();
            LocalDate today = LocalDate.now();
            for (int offset = 0; offset < 8; offset++) {
                String candidate = today.minusDays(offset).format(YMD_FMT);
                zt = ztPool(candidate);
                if (!zt.isEmpty()) {
                    actual = candidate;
                    break;
                }
            }
            if (actual.isEmpty()) {
                actual = today.format(YMD_FMT);
            }
        }
        List<Map<String, Object>> zb = zbPool(actual);
        List<Map<String, Object>> dt = dtPool(actual);

        TreeMap<Integer, Integer> ladder = new TreeMap<>();
        int maxHeight = 0;
        for (Map<String, Object> row : zt) {
            int days = ((Number) (row.get("limit_days") == null ? 0 : row.get("limit_days"))).intValue();
            if (days != 0) {
                ladder.merge(days, 1, Integer::sum);
            }
            if (days > maxHeight) {
                maxHeight = days;
            }
        }
        int total = zt.size() + zb.size();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("date", actual);
        result.put("zt_count", zt.size());
        result.put("zb_count", zb.size());
        result.put("dt_count", dt.size());
        result.put("break_rate", total > 0 ? SimpleHttp.round(zb.size() * 100.0 / total, 1) : 0.0);
        result.put("max_height", maxHeight);
        result.put("ladder", ladder);
        result.put("zt_pool", zt);
        result.put("zb_pool", zb);
        result.put("dt_pool", dt);
        cache.set(key, result, Duration.ofSeconds(300));
        return result;
    }

    /** 东财人气榜 Top N。 */
    public List<Map<String, Object>> emHotRank(int top) {
        String key = "em_hot_rank:" + top;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("appId", "appId01");
        body.put("globalId", "786e4c21-70dc-435a-93bb-38");
        body.put("marketType", "");
        body.put("pageNo", 1);
        body.put("pageSize", top);
        JsonNode resp = limiter.execute(() -> SimpleHttp.postJsonBody(
                "https://emappdata.eastmoney.com/stockrank/getAllCurrentList", body, null, Duration.ofSeconds(10)));
        JsonNode data = resp.path("data");
        if (data.isNull() || data.isMissingNode()) {
            throw new RuntimeException("东财人气榜返回结构缺少 data");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        if (data.isArray()) {
            for (JsonNode row : data) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("rank", SimpleHttp.jsonScalar(row.get("rk")));
                String sc = row.path("sc").asText("");
                m.put("code", sc.length() >= 2 ? sc.substring(2) : sc);
                m.put("market_code", sc);
                m.put("rank_chg", SimpleHttp.jsonScalar(row.get("hisRc")));
                rows.add(m);
            }
        }
        cache.set(key, rows, Duration.ofSeconds(600));
        return rows;
    }

    /** 个股热门概念命中榜。 */
    public List<Map<String, Object>> emHotConcept(String code) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "em_hot_concept:" + norm;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("appId", "appId01");
        body.put("globalId", "786e4c21-70dc-435a-93bb-38");
        body.put("srcSecurityCode", TickerUtil.getPrefix(norm).toUpperCase() + norm);
        JsonNode resp = limiter.execute(() -> SimpleHttp.postJsonBody(
                "https://emappdata.eastmoney.com/stockrank/getHotStockRankList", body, null, Duration.ofSeconds(10)));
        JsonNode data = resp.path("data");
        if (data.isNull() || data.isMissingNode()) {
            throw new RuntimeException("东财热门概念返回结构缺少 data");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        if (data.isArray()) {
            for (JsonNode row : data) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("concept", row.path("conceptName").asText(""));
                m.put("bk", row.path("conceptId").asText(""));
                m.put("hit", num0(row.get("hitCount")));
                rows.add(m);
            }
        }
        cache.set(key, rows, Duration.ofSeconds(600));
        return rows;
    }

    // ---------- 内部：东财 datacenter / 涨停池 ----------

    private List<JsonNode> datacenter(String reportName, String filter, int pageSize,
                                       String sortColumns, String sortTypes) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("reportName", reportName);
        params.put("columns", "ALL");
        params.put("filter", filter);
        params.put("pageNumber", "1");
        params.put("pageSize", String.valueOf(pageSize));
        params.put("sortColumns", sortColumns);
        params.put("sortTypes", sortTypes);
        params.put("source", "WEB");
        params.put("client", "WEB");
        JsonNode d = emGet(DATACENTER_URL, params, null, TIMEOUT);
        JsonNode result = d.path("result");
        List<JsonNode> list = new ArrayList<>();
        if (result.isObject()) {
            JsonNode data = result.path("data");
            if (data.isArray()) {
                data.forEach(list::add);
            }
        }
        return list;
    }

    private JsonNode emGet(String url, Map<String, String> params, Map<String, String> headers, Duration timeout) {
        return limiter.execute(() -> SimpleHttp.getJson(SimpleHttp.withQuery(url, params), headers, timeout));
    }

    private Map<String, String> quoteHeaders() {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Referer", "https://quote.eastmoney.com/");
        h.put("Origin", "https://quote.eastmoney.com");
        return h;
    }

    private List<Map<String, Object>> normalizeLockup(List<JsonNode> rows) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (JsonNode row : rows) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", first10(row.path("FREE_DATE").asText("")));
            m.put("type", row.path("FREE_SHARES_TYPE").asText(""));
            m.put("shares", num0(row.get("FREE_SHARES")));
            m.put("able_shares", num0(row.get("ABLE_FREE_SHARES")));
            m.put("ratio", num0(row.get("FREE_RATIO")));
            out.add(m);
        }
        return out;
    }

    private List<Map<String, Object>> ztPool(String date) {
        return ztApi("getTopicZTPool", "fbt:asc", date).stream().map(row -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", row.path("c").asText(""));
            m.put("name", row.path("n").asText(""));
            m.put("price", row.path("p").asDouble(0) / 1000.0);
            m.put("pct", num0(row.get("zdp")));
            m.put("limit_days", row.path("lbc").asInt(0));
            m.put("industry", row.path("hybk").asText(""));
            m.put("first_seal", formatZtTime(row.path("fbt").asText("")));
            m.put("break_times", row.path("zbc").asInt(0));
            return m;
        }).toList();
    }

    private List<Map<String, Object>> zbPool(String date) {
        return ztApi("getTopicZBPool", "fbt:asc", date).stream().map(row -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", row.path("c").asText(""));
            m.put("name", row.path("n").asText(""));
            m.put("pct", num0(row.get("zdp")));
            m.put("industry", row.path("hybk").asText(""));
            m.put("break_times", row.path("zbc").asInt(0));
            return m;
        }).toList();
    }

    private List<Map<String, Object>> dtPool(String date) {
        return ztApi("getTopicDTPool", "fund:asc", date).stream().map(row -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", row.path("c").asText(""));
            m.put("name", row.path("n").asText(""));
            m.put("pct", num0(row.get("zdp")));
            m.put("industry", row.path("hybk").asText(""));
            return m;
        }).toList();
    }

    private List<JsonNode> ztApi(String endpoint, String sort, String date) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("ut", ZT_UT);
        params.put("dpt", "wz.ztzt");
        params.put("Pageindex", "0");
        params.put("pagesize", "10000");
        params.put("sort", sort);
        params.put("date", date);
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Referer", "https://quote.eastmoney.com/");
        JsonNode payload = limiter.execute(() -> SimpleHttp.getJson(
                SimpleHttp.withQuery("https://push2ex.eastmoney.com/" + endpoint, params),
                headers, Duration.ofSeconds(10)));
        if (!payload.has("data")) {
            throw new RuntimeException("东财 " + endpoint + " 返回结构缺少 data");
        }
        JsonNode pool = payload.path("data").path("pool");
        List<JsonNode> list = new ArrayList<>();
        if (pool.isArray()) {
            pool.forEach(list::add);
        }
        return list;
    }

    private static String formatZtTime(String value) {
        String text = value == null ? "" : value.trim();
        if (text.isEmpty()) {
            return "";
        }
        while (text.length() < 6) {
            text = "0" + text;
        }
        return text.length() == 6 ? text.substring(0, 2) + ":" + text.substring(2, 4) + ":" + text.substring(4, 6) : "";
    }

    private Map<String, Object> boardQuoteRow(JsonNode item) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", item.path("f12").asText(""));
        m.put("name", item.path("f14").asText(""));
        m.put("change_pct", SimpleHttp.jsonScalar(item.get("f3")));
        m.put("lead_stock", item.path("f128").asText(""));
        return m;
    }

    private static String first10(String s) {
        return s != null && s.length() >= 10 ? s.substring(0, 10) : (s == null ? "" : s);
    }

    private static Object num0(JsonNode n) {
        return SimpleHttp.num(n != null && n.isNumber() ? n.doubleValue() : n == null || n.isNull() ? 0 : n.asText("0"));
    }

    private static double numStr(String s) {
        return (s == null || s.isEmpty() || s.equals("-")) ? 0.0 : SimpleHttp.num(s);
    }
}
