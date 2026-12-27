package com.workbench.api.stock;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 新浪财经备用源 —— 从 a-stock-data-desktop sina.py 移植。
 * 东财 push2/push2his 对部分住宅 IP 有间歇性连接级风控（几分钟~数小时自动恢复），
 * 为保证可用性，日级资金流走新浪备胎降级（不同域名、不同风控面）。
 */
@Component
public class SinaClient {

    private static final Duration TIMEOUT = Duration.ofSeconds(15);

    /**
     * 个股资金流备用源（新浪，日度主力净额）。
     * 返回 [{date, close, net_amount(主力净流入,元), turnover}]，按日期升序；取不到返回 []。
     */
    public List<Map<String, Object>> fundFlowBackup(String code, int days) {
        String pre = TickerUtil.getPrefix(code) + code;
        String url = "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/"
                + "MoneyFlow.ssl_qsfx_zjlrqs?page=1&num=" + days
                + "&sort=opendate&asc=0&daima=" + pre;
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", SimpleHttp.UA);
        headers.put("Referer", "https://finance.sina.com.cn/");
        try {
            String text = SimpleHttp.get(url, headers, java.nio.charset.StandardCharsets.UTF_8, TIMEOUT);
            int s = text.indexOf('[');
            int e = text.lastIndexOf(']');
            if (s < 0 || e <= s) {
                return List.of();
            }
            JsonNode arr = SimpleHttp.OM.readTree(text.substring(s, e + 1));
            List<Map<String, Object>> rows = new ArrayList<>();
            for (JsonNode x : arr) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("date", x.path("opendate").asText(null));
                row.put("close", scalar(x.get("trade")));
                row.put("net_amount", parseDouble(x.path("netamount").asText("0")));
                row.put("turnover", scalar(x.get("turnover")));
                rows.add(row);
            }
            // 新浪默认降序，统一转升序
            rows.sort(Comparator.comparing(r -> String.valueOf(r.get("date"))));
            return rows;
        } catch (Exception e) {
            return List.of();
        }
    }

    private static Object scalar(JsonNode n) {
        if (n == null || n.isNull()) {
            return null;
        }
        if (n.isNumber()) {
            return n.doubleValue();
        }
        return n.asText();
    }

    private static double parseDouble(String s) {
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return 0.0;
        }
    }
}
