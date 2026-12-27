package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 巨潮公告、互动易与上证 e 互动数据源 —— 从 a-stock-data-desktop cninfo.py 移植。
 * 互动来源按交易所分流：沪 → 上证 e 互动；深 → 互动易；北交所无公开源。
 */
@Component
public class CninfoClient {

    private static final String SSE_BASE = "https://sns.sseinfo.com";
    private static final String UA = SimpleHttp.UA;
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final ZoneId CN_TZ = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter FMT_MINUTE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private static final Pattern SSE_EMPTY_NOTE =
            Pattern.compile("class=\"m_feed_note\"[^>]*>[^<]*(暂无|暂时没有)[^<]*<");
    private static final Pattern SSE_ABS_TIME =
            Pattern.compile("(\\d{4})\\s*[年\\-/]\\s*(\\d{1,2})\\s*[月\\-/]\\s*(\\d{1,2})\\s*日?\\s*(\\d{1,2}):(\\d{2})");
    private static final Pattern SSE_DAY_WORD_TIME =
            Pattern.compile("^(今天|昨天|前天)\\s*(\\d{1,2}):(\\d{2})$");
    private static final Pattern SSE_MONTH_DAY_TIME =
            Pattern.compile("^(\\d{1,2})-(\\d{1,2})\\s+(\\d{1,2}):(\\d{2})$");
    private static final Pattern SSE_AGO_TIME = Pattern.compile("^(\\d+)\\s*(秒|分钟|小时|天)前$");
    private static final Pattern SSE_CLOCK_TIME = Pattern.compile("^(\\d{1,2}):(\\d{2})$");
    private static final Pattern PAIR_RE =
            Pattern.compile("uid=['\"]?(\\d+)['\"]?[^>]*>\\s*<img[^>]*company/(\\d{6})\\.png");

    private static final TypeReference<List<Map<String, Object>>> LIST_TYPE = new TypeReference<>() {};

    private final StockCacheService cache;
    private final Map<String, String> orgIdMap = new ConcurrentHashMap<>();
    private final Map<String, String> sseUidCache = new ConcurrentHashMap<>();
    private final Map<Integer, List<String[]>> sseCompanyPages = new ConcurrentHashMap<>();

    public CninfoClient(StockCacheService cache) {
        this.cache = cache;
    }

    // ---------- 巨潮公告 ----------

    public List<Map<String, Object>> announcements(String code, int pageSize) {
        String norm = TickerUtil.normTicker(code, true);
        String key = "cninfo_announcements:" + norm + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, String> form = new LinkedHashMap<>();
        form.put("stock", norm + "," + orgId(norm));
        form.put("tabName", "fulltext");
        form.put("pageSize", String.valueOf(pageSize));
        form.put("pageNum", "1");
        form.put("column", "");
        form.put("category", "");
        form.put("plate", "");
        form.put("seDate", "");
        form.put("searchkey", "");
        form.put("secid", "");
        form.put("sortName", "");
        form.put("sortType", "");
        form.put("isHLtitle", "true");
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", UA);
        headers.put("Content-Type", "application/x-www-form-urlencoded");
        headers.put("Referer", "https://www.cninfo.com.cn/new/disclosure");
        headers.put("Origin", "https://www.cninfo.com.cn");

        JsonNode payload = SimpleHttp.postJson(
                "https://www.cninfo.com.cn/new/hisAnnouncement/query", form, headers, TIMEOUT);
        JsonNode announcements = payload.get("announcements");
        if (announcements == null || announcements.isNull()) {
            throw new RuntimeException("巨潮公告返回结构缺少 announcements");
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        if (announcements.isArray()) {
            for (JsonNode item : announcements) {
                JsonNode ts = item.get("announcementTime");
                String day;
                if (ts != null && ts.isNumber()) {
                    SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd");
                    day = sdf.format(new Date(ts.asLong()));
                } else {
                    String s = ts == null ? "" : ts.asText("");
                    day = s.substring(0, Math.min(10, s.length()));
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("title", item.path("announcementTitle").asText(""));
                m.put("type", item.path("announcementTypeName").asText(""));
                m.put("date", day);
                m.put("url", "https://www.cninfo.com.cn/new/disclosure/detail?annoId="
                        + item.path("announcementId").asText(""));
                rows.add(m);
            }
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    // ---------- 互动易 / 上证 e 互动统一入口 ----------

    public Map<String, Object> investorInteraction(String code, int limit) {
        String norm = TickerUtil.normTicker(code, true);
        String prefix = TickerUtil.getPrefix(norm);
        if (prefix.equals("bj") || (!prefix.equals("sh") && !prefix.equals("sz"))) {
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("source", "unsupported");
            r.put("items", List.of());
            r.put("available", false);
            r.put("note", "北交所当前无公开投资者互动数据源");
            return r;
        }
        List<Map<String, Object>> items;
        String source;
        if (prefix.equals("sh")) {
            items = sseEInteraction(norm, limit);
            source = "sse_e";
        } else {
            items = cninfoIrm(norm, limit);
            source = "cninfo_irm";
        }
        int answered = 0;
        for (Map<String, Object> item : items) {
            if (item.get("answer") != null && !String.valueOf(item.get("answer")).isEmpty()) {
                answered++;
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("source", source);
        result.put("items", items);
        result.put("answered_ratio", items.isEmpty() ? 0 : SimpleHttp.round(answered * 100.0 / items.size(), 1));
        return result;
    }

    private List<Map<String, Object>> cninfoIrm(String code, int pageSize) {
        String key = "cninfo_irm:" + code + ":" + pageSize;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, String> headers = Map.of("User-Agent", UA);
        JsonNode lookup = SimpleHttp.postJson(
                "https://irm.cninfo.com.cn/newircs/index/queryKeyboardInfo",
                Map.of("keyWord", code), headers, Duration.ofSeconds(10));
        JsonNode data = lookup.get("data");
        if (data == null || data.isNull()) {
            throw new RuntimeException("互动易代码查询返回结构缺少 data");
        }
        List<Map<String, Object>> result = new ArrayList<>();
        if (data.isArray() && !data.isEmpty()) {
            String orgId = data.get(0).path("secid").asText("");
            Map<String, String> params = new LinkedHashMap<>();
            params.put("_t", "1");
            params.put("stockcode", code);
            params.put("orgId", orgId);
            params.put("pageSize", String.valueOf(pageSize));
            params.put("pageNum", "1");
            params.put("keyWord", "");
            params.put("startDay", "");
            params.put("endDay", "");
            JsonNode payload = SimpleHttp.postJson(
                    SimpleHttp.withQuery("https://irm.cninfo.com.cn/newircs/company/question", params),
                    Map.of(), headers, Duration.ofSeconds(10));
            JsonNode rows = payload.get("rows");
            if (rows == null || rows.isNull()) {
                throw new RuntimeException("互动易问答返回结构缺少 rows");
            }
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd HH:mm");
            if (rows.isArray()) {
                for (JsonNode item : rows) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("code", item.path("stockCode").asText(code));
                    m.put("company", item.path("companyShortName").asText(""));
                    m.put("question", item.path("mainContent").asText(""));
                    JsonNode answer = item.get("attachedContent");
                    m.put("answer", answer == null || answer.isNull() ? null : answer.asText());
                    m.put("answerer", item.path("attachedAuthor").asText(""));
                    JsonNode pub = item.get("pubDate");
                    m.put("ask_time", pub != null && pub.isNumber() ? sdf.format(new Date(pub.asLong())) : "");
                    result.add(m);
                }
            }
        }
        cache.set(key, result, cache.untilEod());
        return result;
    }

    private List<Map<String, Object>> sseEInteraction(String code, int limit) {
        String key = "sse_interaction:" + code + ":" + limit;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        if (!TickerUtil.getPrefix(code).equals("sh")) {
            throw new IllegalArgumentException(code + " 不是沪市证券");
        }
        String uid = sseCompanyUid(code);
        Map<String, String> form = new LinkedHashMap<>();
        form.put("typeCode", "company");
        form.put("type", "11");
        form.put("pageSize", String.valueOf(Math.min(Math.max(limit, 1), 50)));
        form.put("uid", uid);
        form.put("page", "1");
        Map<String, String> headers = Map.of("User-Agent", UA, "Referer", SSE_BASE + "/");
        String text = new String(
                SimpleHttp.postBytes(SSE_BASE + "/ajax/userfeeds.do", form, headers, TIMEOUT),
                StandardCharsets.UTF_8);
        List<Map<String, Object>> rows = parseSseFeed(text);
        if (rows.isEmpty() && !SSE_EMPTY_NOTE.matcher(text).find()) {
            throw new RuntimeException("上证 e 互动响应既无问答也无空数据提示");
        }
        for (Map<String, Object> row : rows) {
            if (!code.equals(row.get("code"))) {
                throw new RuntimeException("上证 e 互动返回了其他公司的问答");
            }
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    // ---------- 内部：巨潮 orgId 与上证 uid 解析 ----------

    private String orgId(String code) {
        if (orgIdMap.isEmpty()) {
            JsonNode payload = SimpleHttp.getJson(
                    "http://www.cninfo.com.cn/new/data/szse_stock.json",
                    Map.of("User-Agent", UA), TIMEOUT);
            JsonNode list = payload.get("stockList");
            if (list == null || !list.isArray()) {
                throw new RuntimeException("巨潮股票映射返回结构缺少 stockList");
            }
            for (JsonNode row : list) {
                orgIdMap.put(row.path("code").asText(), row.path("orgId").asText());
            }
        }
        return orgIdMap.getOrDefault(code, "gs" + TickerUtil.getPrefix(code) + "0" + code);
    }

    private String sseCompanyUid(String code) {
        if (sseUidCache.containsKey(code)) {
            return sseUidCache.get(code);
        }
        int low = 1, high = 1;
        while (true) {
            List<String[]> pairs = sseCompanyPage(high);
            if (pairs.isEmpty() || pairs.get(pairs.size() - 1)[0].compareTo(code) >= 0) {
                break;
            }
            low = high + 1;
            high = high * 2;
        }
        while (low <= high) {
            int mid = (low + high) / 2;
            List<String[]> pairs = sseCompanyPage(mid);
            if (pairs.isEmpty() || code.compareTo(pairs.get(0)[0]) < 0) {
                high = mid - 1;
            } else if (code.compareTo(pairs.get(pairs.size() - 1)[0]) > 0) {
                low = mid + 1;
            } else {
                break;
            }
        }
        String uid = sseUidCache.get(code);
        if (uid == null) {
            throw new IllegalArgumentException("上证 e 互动没有 " + code);
        }
        return uid;
    }

    private List<String[]> sseCompanyPage(int page) {
        List<String[]> cached = sseCompanyPages.get(page);
        if (cached != null) {
            return cached;
        }
        Map<String, String> form = new LinkedHashMap<>();
        form.put("code", "0");
        form.put("order", "2");
        form.put("areaId", "0");
        form.put("page", String.valueOf(page));
        JsonNode payload = SimpleHttp.postJson(SSE_BASE + "/allcompany.do", form,
                Map.of("User-Agent", UA, "Referer", SSE_BASE + "/"), TIMEOUT);
        JsonNode contentNode = payload.get("content");
        if (contentNode == null || !contentNode.isTextual()) {
            throw new RuntimeException("上证 e 互动公司列表第 " + page + " 页缺少 content");
        }
        Matcher m = PAIR_RE.matcher(contentNode.asText());
        List<String[]> pairs = new ArrayList<>();
        while (m.find()) {
            pairs.add(new String[]{m.group(2), m.group(1)}); // code, uid
        }
        if (pairs.isEmpty() && page == 1) {
            throw new RuntimeException("上证 e 互动公司列表无法解析");
        }
        sseCompanyPages.put(page, pairs);
        for (String[] p : pairs) {
            sseUidCache.put(p[0], p[1]);
        }
        return pairs;
    }

    private List<Map<String, Object>> parseSseFeed(String text) {
        List<Map<String, Object>> rows = new ArrayList<>();
        String[] chunks = text.split("<div class=\"m_feed_item[^\"]*\" id=\"item-", -1);
        for (int i = 1; i < chunks.length; i++) {
            String chunk = chunks[i];
            Matcher idMatcher = Pattern.compile("^(\\d+)").matcher(chunk);
            if (!idMatcher.find()) {
                throw new RuntimeException("上证 e 互动条目 ID 结构改变");
            }
            String itemIdStr = idMatcher.group(1);
            int sep = chunk.indexOf("class=\"m_feed_detail m_qa\"");
            String askPart = sep >= 0 ? chunk.substring(0, sep) : chunk;
            String answerPart = sep >= 0 ? chunk.substring(sep) : "";

            String company = "";
            String code = "";
            String questionText = "";
            Matcher original = Pattern.compile(
                    "<div class=\"m_feed_txt\"[^>]*>\\s*<a[^>]*>:([^\\(]*?)\\((\\d{6})\\)</a>(.*?)</div>",
                    Pattern.DOTALL).matcher(askPart);
            if (original.find()) {
                company = plain(original.group(1));
                code = original.group(2);
                questionText = plain(original.group(3));
            } else {
                throw new RuntimeException("上证 e 互动第 " + itemIdStr + " 条无法解析");
            }

            Matcher askTimeMatcher = Pattern.compile(
                    "<div class=\"m_feed_from\"[^>]*>\\s*<span>([^<]+)</span>").matcher(askPart);
            if (!askTimeMatcher.find()) {
                throw new RuntimeException("上证 e 互动第 " + itemIdStr + " 条无法解析");
            }
            String askTimeRaw = askTimeMatcher.group(1);
            String askTime = sseTime(askTimeRaw);
            if (askTime == null) {
                throw new RuntimeException("上证 e 互动第 " + itemIdStr + " 条的提问时间认不出: " + askTimeRaw);
            }

            String answer = null;
            String answerTime = null;
            if (!answerPart.isEmpty()) {
                Matcher body = Pattern.compile("<div class=\"m_feed_txt\"[^>]*>(.*?)</div>", Pattern.DOTALL)
                        .matcher(answerPart);
                Matcher when = Pattern.compile("<div class=\"m_feed_from\"[^>]*>\\s*<span>([^<]+)</span>")
                        .matcher(answerPart);
                if (!body.find() || !when.find()) {
                    throw new RuntimeException("上证 e 互动回复结构改变");
                }
                answer = plain(body.group(1));
                answerTime = sseTime(when.group(1));
                if (answerTime == null) {
                    throw new RuntimeException("上证 e 互动第 " + itemIdStr + " 条的回复时间认不出: " + when.group(1));
                }
            }

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", itemIdStr);
            m.put("code", code);
            m.put("company", company);
            m.put("question", questionText);
            m.put("ask_time", askTime);
            m.put("answer", answer);
            m.put("answer_time", answerTime);
            rows.add(m);
        }
        return rows;
    }

    /** 站点时间文案（绝对/昨天/前天/刚刚/几小时前/M-D）→ YYYY-MM-DD HH:MM。 */
    static String sseTime(String text) {
        return sseTime(text, LocalDateTime.now(CN_TZ));
    }

    static String sseTime(String text, LocalDateTime now) {
        String t = text == null ? "" : text.trim();
        Matcher m = SSE_ABS_TIME.matcher(t);
        try {
            if (m.find()) {
                return LocalDateTime.of(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
                        Integer.parseInt(m.group(3)), Integer.parseInt(m.group(4)),
                        Integer.parseInt(m.group(5))).format(FMT_MINUTE);
            }
            m = SSE_DAY_WORD_TIME.matcher(t);
            if (m.matches()) {
                int days = switch (m.group(1)) {
                    case "今天" -> 0;
                    case "昨天" -> 1;
                    default -> 2;
                };
                return now.minusDays(days).withHour(Integer.parseInt(m.group(2)))
                        .withMinute(Integer.parseInt(m.group(3))).withSecond(0).withNano(0).format(FMT_MINUTE);
            }
            m = SSE_MONTH_DAY_TIME.matcher(t);
            if (m.matches()) {
                LocalDateTime when = LocalDateTime.of(now.getYear(), Integer.parseInt(m.group(1)),
                        Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)),
                        Integer.parseInt(m.group(4)));
                // 跨年：1 月里看到「12-31」是去年的
                if (when.minusDays(1).isAfter(now)) {
                    when = when.minusYears(1);
                }
                return when.format(FMT_MINUTE);
            }
            m = SSE_AGO_TIME.matcher(t);
            if (m.matches()) {
                long n = Long.parseLong(m.group(1));
                LocalDateTime past = switch (m.group(2)) {
                    case "秒" -> now.minusSeconds(n);
                    case "分钟" -> now.minusMinutes(n);
                    case "小时" -> now.minusHours(n);
                    default -> now.minusDays(n);
                };
                return past.format(FMT_MINUTE);
            }
            if (t.equals("刚刚") || t.equals("刚才")) {
                return now.format(FMT_MINUTE);
            }
            m = SSE_CLOCK_TIME.matcher(t);
            if (m.matches()) {
                return now.withHour(Integer.parseInt(m.group(1)))
                        .withMinute(Integer.parseInt(m.group(2))).withSecond(0).withNano(0).format(FMT_MINUTE);
            }
        } catch (Exception e) {
            return null; // 2 月 30 日或过大数值等不认得，返回 null
        }
        return null;
    }

    private static String plain(String fragment) {
        if (fragment == null) {
            return "";
        }
        String stripped = fragment.replaceAll("<[^>]+>", "")
                .replace("&nbsp;", " ")
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&ldquo;", "“")
                .replace("&rdquo;", "”")
                .trim();
        return stripped.replaceAll("\\s+", " ");
    }
}
