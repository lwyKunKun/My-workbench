package com.workbench.api.stock;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 估值服务 —— 从 a-stock-data-desktop valuation.py 1:1 移植。
 * 组合行情 + 一致预期，服务端算出结论性指标（前向PE / PEG / PE消化年限），
 * 调用方不需要自己再算，也不喂原始数据给 AI。
 */
@Service
public class ValuationService {

    /** A股成长股合理估值锚点，所有行业统一用 30x */
    private static final double TARGET_PE = 30;

    private final TencentQuoteClient tencent;
    private final ThsClient ths;

    public ValuationService(TencentQuoteClient tencent, ThsClient ths) {
        this.tencent = tencent;
        this.ths = ths;
    }

    /** 前向PE = 当前股价 / 未来年度一致预期EPS。 */
    public static Double forwardPe(double price, Double epsForecast) {
        if (epsForecast == null || epsForecast <= 0) {
            return null;
        }
        return round1(price / epsForecast);
    }

    /** 当前PE消化到目标PE需要多少年。cagr = 下一年EPS/当年EPS - 1。 */
    public static Double peDigestion(Double currentPe, Double cagr) {
        if (currentPe == null || currentPe <= TARGET_PE) {
            return 0.0;
        }
        if (cagr == null || cagr <= 0) {
            return null; // 负增长无法消化
        }
        return round1(Math.log(currentPe / TARGET_PE) / Math.log(1 + cagr));
    }

    /** PEG = 前向PE / (CAGR * 100)。<1 便宜，1~1.5 合理，>1.5 贵。 */
    public static Double calcPeg(Double pe, Double cagr) {
        if (pe == null || cagr == null || cagr <= 0) {
            return null;
        }
        return Math.round(pe / (cagr * 100) * 100.0) / 100.0;
    }

    public static String pegVerdict(Double peg) {
        if (peg == null) {
            return "无法计算（缺一致预期或负增长）";
        }
        if (peg < 1) {
            return "便宜";
        }
        if (peg <= 1.5) {
            return "合理";
        }
        return "偏贵";
    }

    /** 使用已获取的行情与一致预期计算估值，避免聚合器重复请求。 */
    @SuppressWarnings("unchecked")
    public Map<String, Object> valuationFromInputs(String code,
                                                   Map<String, Object> q,
                                                   Map<String, Object> eps) {
        if (q == null || q.isEmpty()) {
            return Map.of("error", "未取到 " + code + " 的行情");
        }
        double price = (Double) q.get("price");
        Double epsCur = (Double) eps.get("eps_cur");
        Double epsNext = (Double) eps.get("eps_next");

        Double peFwd = epsCur != null ? forwardPe(price, epsCur) : null;
        Double cagr = (epsCur != null && epsNext != null && epsCur != 0)
                ? epsNext / epsCur - 1
                : null;
        Double peg = (peFwd != null && cagr != null) ? calcPeg(peFwd, cagr) : null;
        Double digest = (peFwd != null && cagr != null) ? peDigestion(peFwd, cagr) : null;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("code", code);
        result.put("name", q.get("name"));
        result.put("price", price);
        result.put("is_stale", q.getOrDefault("is_stale", false));
        result.put("mcap_yi", q.get("mcap_yi"));
        result.put("pe_ttm", q.get("pe_ttm"));
        result.put("pe_static", q.get("pe_static"));
        result.put("pb", q.get("pb"));
        result.put("turnover_pct", q.get("turnover_pct"));
        result.put("covered", eps.getOrDefault("covered", false));
        result.put("analyst_count", eps.getOrDefault("analyst_count", 0));
        result.put("eps_cur", epsCur);
        result.put("eps_next", epsNext);
        result.put("pe_fwd", peFwd);
        result.put("cagr_pct", cagr != null ? round1(cagr * 100) : null);
        result.put("peg", peg);
        result.put("peg_verdict", pegVerdict(peg));
        result.put("digest_years", digest);
        return result;
    }

    /** 单票完整估值 —— 一个调用拿全部结论性指标。 */
    public Map<String, Object> fullValuation(String code) {
        Map<String, Map<String, Object>> quotes = tencent.quote(List.of(code));
        Map<String, Object> q = quotes.get(code);
        if (q == null && !quotes.isEmpty()) {
            q = quotes.values().iterator().next();
        }
        return valuationFromInputs(code, q, ths.thsEpsForecast(code));
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
