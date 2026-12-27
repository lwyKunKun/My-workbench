package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.springframework.stereotype.Component;

import java.nio.charset.Charset;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 同花顺数据源 —— 从 a-stock-data-desktop ths.py 移植。
 * 机构一致预期 EPS：直连 basic.10jqka.com.cn，解析 HTML 表格（Jsoup 替代 pandas.read_html）。
 * A 股热榜：dq.10jqka.com.cn JSON 接口。
 */
@Component
public class ThsClient {

    private static final Charset GBK = Charset.forName("GBK");
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private final StockCacheService cache;

    public ThsClient(StockCacheService cache) {
        this.cache = cache;
    }

    /**
     * 机构一致预期 EPS。
     * 返回 {covered, analyst_count, eps_cur, eps_next, eps_next2, years: [...]}；
     * analyst_count < 3 的覆盖度低，估值参考性弱；无覆盖返回 {covered: false, note}。
     */
    public Map<String, Object> thsEpsForecast(String code) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "ths_eps:" + norm;
        Map<String, Object> cached = cache.get(key, MAP_TYPE);
        if (cached != null) {
            return cached;
        }

        String url = "https://basic.10jqka.com.cn/new/" + norm + "/worth.html";
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", SimpleHttp.UA);
        headers.put("Referer", "https://basic.10jqka.com.cn/");

        Document doc;
        try {
            String html = SimpleHttp.get(url, headers, GBK, TIMEOUT);
            doc = Jsoup.parse(html);
        } catch (Exception e) {
            return Map.of("covered", false, "error", "一致预期请求失败: " + e.getMessage());
        }

        // 找含"每股收益"/"均值"的表格；优先 caption 精确的「汇总--预测年报每股收益」
        Element target = null;
        for (Element table : doc.select("table")) {
            Element caption = table.selectFirst("caption");
            if (caption != null && caption.text().contains("预测年报每股收益")) {
                target = table;
                break;
            }
        }
        if (target == null) {
            for (Element table : doc.select("table")) {
                Elements ths = table.select("thead th");
                boolean hit = false;
                for (Element th : ths) {
                    String t = th.text();
                    if (t.contains("每股收益") || t.contains("均值")) {
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    target = table;
                    break;
                }
            }
        }
        if (target == null) {
            return Map.of("covered", false, "note", "无机构覆盖（小盘/次新/ST 常见）");
        }

        List<String> headersText = new ArrayList<>();
        for (Element th : target.select("thead th")) {
            headersText.add(th.text().trim());
        }
        int idxMean = firstIndexOf(headersText, "均值");
        int idxCount = firstIndexOf(headersText, "预测机构数");

        List<Map<String, Object>> years = new ArrayList<>();
        for (Element tr : target.select("tbody tr")) {
            Elements cells = tr.children();
            if (cells.isEmpty()) {
                continue;
            }
            Map<String, Object> year = new LinkedHashMap<>();
            year.put("year", cells.get(0).text().trim());
            year.put("eps_mean", idxMean >= 0 && idxMean < cells.size() ? parseDoubleOrNull(cells.get(idxMean).text()) : null);
            year.put("analyst_count", idxCount >= 0 && idxCount < cells.size() ? parseIntOrZero(cells.get(idxCount).text()) : 0);
            years.add(year);
        }

        Double epsCur = years.isEmpty() ? null : (Double) years.get(0).get("eps_mean");
        Double epsNext = years.size() >= 2 ? (Double) years.get(1).get("eps_mean") : null;
        Double epsNext2 = years.size() >= 3 ? (Double) years.get(2).get("eps_mean") : null;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("covered", epsCur != null);
        result.put("analyst_count", years.isEmpty() ? 0 : years.get(0).get("analyst_count"));
        result.put("eps_cur", epsCur);
        result.put("eps_next", epsNext);
        result.put("eps_next2", epsNext2);
        result.put("years", years);
        cache.set(key, result, cache.untilEod());
        return result;
    }

    /**
     * 同花顺 A 股热榜。period 可选 hour/day。
     * 返回 [{rank, code, name, heat, pct, rank_chg, concepts, tag}]。
     */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> thsHotList(String period) {
        if (!period.equals("hour") && !period.equals("day")) {
            throw new IllegalArgumentException("period 须为 hour/day");
        }
        String key = "ths_hot:" + period;
        List<Map<String, Object>> cached = cache.get(key, new TypeReference<>() {});
        if (cached != null) {
            return cached;
        }
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", SimpleHttp.UA);
        headers.put("Referer", "https://basic.10jqka.com.cn/");
        JsonNode payload = SimpleHttp.getJson(SimpleHttp.withQuery(
                "https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock",
                Map.of("stock_type", "a", "type", period, "list_type", "normal")),
                headers, Duration.ofSeconds(10));
        JsonNode data = payload.path("data");
        if (!data.isObject() || !data.has("stock_list")) {
            throw new RuntimeException("同花顺热榜返回结构缺少 data.stock_list");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        for (JsonNode item : data.path("stock_list")) {
            JsonNode tag = item.path("tag");
            List<String> concepts = new ArrayList<>();
            for (JsonNode c : tag.path("concept_tag")) {
                concepts.add(c.asText());
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("rank", scalar(item.get("order")));
            row.put("code", item.path("code").asText(""));
            row.put("name", item.path("name").asText(""));
            row.put("heat", scalar(item.get("rate")));
            row.put("pct", scalar(item.get("rise_and_fall")));
            row.put("rank_chg", scalar(item.get("hot_rank_chg")));
            row.put("concepts", concepts);
            row.put("tag", tag.path("popularity_tag").asText(""));
            rows.add(row);
        }
        cache.set(key, rows, Duration.ofSeconds(600));
        return rows;
    }

    // ---------- 内部 ----------

    private static int firstIndexOf(List<String> headers, String keyword) {
        for (int i = 0; i < headers.size(); i++) {
            if (headers.get(i).contains(keyword)) {
                return i;
            }
        }
        return -1;
    }

    private static Double parseDoubleOrNull(String s) {
        try {
            String t = s == null ? "" : s.trim();
            return t.isEmpty() ? null : Double.parseDouble(t);
        } catch (Exception e) {
            return null;
        }
    }

    private static int parseIntOrZero(String s) {
        try {
            String t = s == null ? "" : s.trim();
            return t.isEmpty() ? 0 : (int) Double.parseDouble(t);
        } catch (Exception e) {
            return 0;
        }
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
}
