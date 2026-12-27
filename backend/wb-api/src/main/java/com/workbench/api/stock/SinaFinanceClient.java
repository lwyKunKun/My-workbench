package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * 新浪财报三表数据源 —— 从 a-stock-data-desktop sina_finance.py 移植。
 * 返回利润表(lrb)、资产负债表(fzb)或现金流量表(llb)并归一化财务摘要字段。
 */
@Component
public class SinaFinanceClient {

    private static final String FINANCE_URL =
            "https://quotes.sina.cn/cn/api/openapi.php/CompanyFinanceService.getFinanceReport2022";
    private static final Duration TIMEOUT = Duration.ofSeconds(15);
    private static final TypeReference<List<Map<String, Object>>> LIST_TYPE = new TypeReference<>() {};

    private final StockCacheService cache;

    public SinaFinanceClient(StockCacheService cache) {
        this.cache = cache;
    }

    /** 返回新浪利润表(lrb)、资产负债表(fzb)或现金流量表(llb)。 */
    public List<Map<String, Object>> sinaFinancialReport(String code, String reportType, int num) {
        String norm = TickerUtil.normTicker(code, true);
        if (!List.of("lrb", "fzb", "llb").contains(reportType)) {
            throw new IllegalArgumentException("report_type 须为 lrb/fzb/llb");
        }
        String key = "sina_finance:" + norm + ":" + reportType + ":" + num;
        List<Map<String, Object>> cached = cache.get(key, LIST_TYPE);
        if (cached != null) {
            return cached;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("paperCode", TickerUtil.getPrefix(norm) + norm);
        params.put("source", reportType);
        params.put("type", "0");
        params.put("page", "1");
        params.put("num", String.valueOf(num));
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", SimpleHttp.UA);

        JsonNode payload = SimpleHttp.getJson(SimpleHttp.withQuery(FINANCE_URL, params), headers, TIMEOUT);
        JsonNode reportList = payload.path("result").path("data").path("report_list");
        if (reportList.isNull() || reportList.isMissingNode()) {
            throw new RuntimeException("新浪财报返回结构缺少 result.data.report_list");
        }
        if (!reportList.isObject()) {
            throw new RuntimeException("新浪财报 report_list 不是对象");
        }

        List<String> periods = new ArrayList<>();
        reportList.fieldNames().forEachRemaining(periods::add);
        Collections.sort(periods, Collections.reverseOrder());

        List<Map<String, Object>> rows = new ArrayList<>();
        for (String period : periods.stream().limit(num).toList()) {
            JsonNode obj = reportList.path(period);
            Map<String, Object> rec = new LinkedHashMap<>();
            rec.put("报告期", period.substring(0, 4) + "-" + period.substring(4, 6) + "-" + period.substring(6, 8));
            JsonNode dataArr = obj.path("data");
            if (dataArr.isArray()) {
                for (JsonNode item : dataArr) {
                    String title = item.path("item_title").asText("");
                    JsonNode value = item.get("item_value");
                    if (title.isEmpty() || value == null || value.isNull()) {
                        continue;
                    }
                    rec.put(title, SimpleHttp.jsonScalar(value));
                    JsonNode yoy = item.get("item_tongbi");
                    if (yoy != null && !yoy.isNull() && !yoy.asText("").isEmpty()) {
                        rec.put(title + "_同比", SimpleHttp.jsonScalar(yoy));
                    }
                }
            }
            rows.add(rec);
        }
        cache.set(key, rows, cache.untilEod());
        return rows;
    }

    /** 并发拉三张报表并归一化为报告所需字段。 */
    public Map<String, Object> buildFinancialSummary(String code) {
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<List<Map<String, Object>>> incomeF = pool.submit(() -> sinaFinancialReport(code, "lrb", 8));
            Future<List<Map<String, Object>>> balanceF = pool.submit(() -> sinaFinancialReport(code, "fzb", 2));
            Future<List<Map<String, Object>>> cashflowF = pool.submit(() -> sinaFinancialReport(code, "llb", 2));

            List<Map<String, Object>> incomeRaw = incomeF.get();
            List<Map<String, Object>> balances = balanceF.get();
            List<Map<String, Object>> cashflows = cashflowF.get();

            List<Map<String, Object>> income = new ArrayList<>();
            Map<String, Object> annual = Map.of();
            for (Map<String, Object> row : incomeRaw) {
                Map<String, Object> normalized = incomeRow(row);
                income.add(normalized);
            }
            for (Map<String, Object> row : income) {
                if (String.valueOf(row.get("date")).endsWith("12-31")) {
                    annual = row;
                    break;
                }
            }
            List<Map<String, Object>> incomeTop = income.subList(0, Math.min(6, income.size()));

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("income", incomeTop);
            result.put("balance", !balances.isEmpty() ? balanceRow(balances.get(0)) : Map.of());
            result.put("cashflow", !cashflows.isEmpty() ? cashflowRow(cashflows.get(0)) : Map.of());
            result.put("annual", annual);
            result.put("latest_quarter", !income.isEmpty() ? income.get(0) : Map.of());
            return result;
        } catch (Exception e) {
            throw new RuntimeException("新浪财务三表聚合失败: " + rootMessage(e), e);
        }
    }

    // ---------- 内部归一化 ----------

    private Map<String, Object> incomeRow(Map<String, Object> row) {
        List<String> revenueAliases = List.of("营业总收入", "营业收入", "主营业务收入");
        List<String> profitAliases = List.of("归属于母公司所有者的净利润", "归属于上市公司股东的净利润", "归母净利润");
        Double revenue = pick(row, revenueAliases);
        Double netProfit = pick(row, profitAliases);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", row.getOrDefault("报告期", ""));
        m.put("revenue", revenue);
        m.put("revenue_yoy", pickYoy(row, revenueAliases));
        m.put("net_profit", netProfit);
        m.put("net_profit_yoy", pickYoy(row, profitAliases));
        m.put("net_margin_pct", revenue != null && revenue != 0 && netProfit != null
                ? SimpleHttp.round(netProfit / revenue * 100, 2) : null);
        m.put("eps", pick(row, List.of("基本每股收益", "每股收益")));
        return m;
    }

    private Map<String, Object> balanceRow(Map<String, Object> row) {
        Double totalAssets = pick(row, List.of("资产总计", "总资产"));
        Double totalLiabilities = pick(row, List.of("负债合计", "总负债"));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", row.getOrDefault("报告期", ""));
        m.put("cash", pick(row, List.of("货币资金")));
        m.put("inventory", pick(row, List.of("存货")));
        m.put("current_assets", pick(row, List.of("流动资产合计")));
        m.put("total_assets", totalAssets);
        m.put("short_borrowings", pick(row, List.of("短期借款")));
        m.put("current_liabilities", pick(row, List.of("流动负债合计")));
        m.put("total_liabilities", totalLiabilities);
        m.put("equity", pick(row, List.of("归属于母公司股东权益合计", "归属于母公司所有者权益合计", "股东权益合计")));
        m.put("debt_ratio_pct", totalAssets != null && totalAssets != 0 && totalLiabilities != null
                ? SimpleHttp.round(totalLiabilities / totalAssets * 100, 2) : null);
        return m;
    }

    private Map<String, Object> cashflowRow(Map<String, Object> row) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", row.getOrDefault("报告期", ""));
        m.put("operating", pick(row, List.of("经营活动产生的现金流量净额")));
        m.put("investing", pick(row, List.of("投资活动产生的现金流量净额")));
        m.put("financing", pick(row, List.of("筹资活动产生的现金流量净额")));
        m.put("cash_change", pick(row, List.of("现金及现金等价物净增加额", "现金净增加额")));
        return m;
    }

    private static Double pick(Map<String, Object> row, List<String> aliases) {
        for (String alias : aliases) {
            if (row.containsKey(alias)) {
                return SimpleHttp.numOrNull(row.get(alias));
            }
        }
        for (Map.Entry<String, Object> en : row.entrySet()) {
            for (String alias : aliases) {
                if (en.getKey().contains(alias)) {
                    return SimpleHttp.numOrNull(en.getValue());
                }
            }
        }
        return null;
    }

    private static Double pickYoy(Map<String, Object> row, List<String> aliases) {
        return pick(row, aliases.stream().map(a -> a + "_同比").toList());
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t) {
            t = t.getCause();
        }
        return t.getMessage();
    }
}
