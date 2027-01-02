package com.workbench.api.stock;

import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.workbench.api.admin.SecurityUtils.getLoginUser;

/**
 * 股票工作台 API（Sa-Token 登录）—— 对齐 a-stock-data-desktop 数据查询契约（零 token）：
 * 实时行情（腾讯批量）、估值结论、资金流（分钟+日级）、概念板块、全维度快照。
 * 响应字段与桌面端 JSON 同名（pe_ttm / change_pct / windows.5d…），便于前端对照迁移。
 */
@RestController
@RequestMapping("/stock")
public class StockController {

    private final TencentQuoteClient tencent;
    private final EastmoneyClient eastmoney;
    private final ValuationService valuation;
    private final SnapshotService snapshot;
    private final StockCacheService cache;
    private final DataTaskService dataTask;
    private final SwIndustryClient swIndustry;

    public StockController(TencentQuoteClient tencent,
                           EastmoneyClient eastmoney,
                           ValuationService valuation,
                           SnapshotService snapshot,
                           StockCacheService cache,
                           DataTaskService dataTask,
                           SwIndustryClient swIndustry) {
        this.tencent = tencent;
        this.eastmoney = eastmoney;
        this.valuation = valuation;
        this.snapshot = snapshot;
        this.cache = cache;
        this.dataTask = dataTask;
        this.swIndustry = swIndustry;
    }

    /** 实时行情（腾讯，不封 IP，可批量）：/stock/quote?codes=600519,000300,510300 */
    @GetMapping("/quote")
    public R<Map<String, Map<String, Object>>> quote(@RequestParam String codes) {
        getLoginUser();
        List<String> list = Arrays.stream(codes.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        if (list.isEmpty()) {
            return R.fail(400, "codes 不能为空");
        }
        try {
            return R.ok(tencent.quote(list));
        } catch (Exception e) {
            return R.fail(502, "行情获取失败: " + e.getMessage());
        }
    }

    /** 完整估值 —— 前向PE/PEG/消化年限，服务端直接出结论。 */
    @GetMapping("/valuation/{code}")
    public R<Map<String, Object>> valuation(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            return R.ok(valuation.fullValuation(c));
        } catch (Exception e) {
            return R.fail(502, "估值获取失败: " + e.getMessage());
        }
    }

    /** 资金流 —— 分钟级（当日）+ 日级（5/20/60日聚合）。 */
    @GetMapping("/fundflow/{code}")
    public R<Map<String, Object>> fundflow(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("minute", eastmoney.fundFlowMinute(c));
            result.put("daily", eastmoney.fundFlowDaily(c));
            return R.ok(result);
        } catch (Exception e) {
            return R.fail(502, "资金流获取失败: " + e.getMessage());
        }
    }

    /** 个股所属板块/概念归属。 */
    @GetMapping("/concept/{code}")
    public R<Map<String, Object>> concept(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            return R.ok(eastmoney.conceptBlocks(c));
        } catch (Exception e) {
            return R.fail(502, "概念板块获取失败: " + e.getMessage());
        }
    }

    /** 全维度快照 —— 个股详情页的数据底座（并发抓取，零 token）。 */
    /** 申万行业归属（§6.7 消除前视偏差）：按查询日取最近生效的行业（v3.11.4）。 */
    @GetMapping("/sw-industry/{code}")
    public R<Map<String, Object>> swIndustry(@PathVariable String code,
                                             @RequestParam(required = false) String asOf) {
        getLoginUser();
        return R.ok(swIndustry.industryAsOf(code, asOf));
    }

    @GetMapping("/snapshot/{code}")
    public R<Map<String, Object>> snapshot(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            return R.ok(snapshot.buildSnapshot(c));
        } catch (Exception e) {
            return R.fail(502, "快照获取失败: " + e.getMessage());
        }
    }

    /** 清缓存（管理）：/stock/cache/clear?prefix=quote */
    @PostMapping("/cache/clear")
    public R<Map<String, Object>> clearCache(@RequestParam(required = false) String prefix) {
        getLoginUser();
        long cleared = cache.clear(prefix);
        return R.ok(Map.of("cleared", cleared));
    }

    // ---------- 全维度纯数据（零 token，按日缓存） ----------

    /** 发起采集：已有当日缓存直接返回 done；否则启动后台采集任务。 */
    @PostMapping("/data/{code}/collect")
    public R<Map<String, Object>> collect(@PathVariable String code,
                                          @RequestBody(required = false) Map<String, Object> body) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        boolean refresh = body != null && Boolean.TRUE.equals(body.get("refresh"));
        DataTaskService.CollectResult result = dataTask.createCollectTask(c, refresh);
        Map<String, Object> data = new LinkedHashMap<>(result.status());
        if (result.reusedReport()) {
            data.put("reused_report", true);
        }
        return R.ok(data);
    }

    /** 查询采集进度（前端轮询）。 */
    @GetMapping("/data/{code}/status")
    public R<Map<String, Object>> dataStatus(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        Map<String, Object> status = dataTask.getDataStatus(c);
        if (status == null) {
            return R.fail(404, "未找到 " + c + " 的数据采集任务");
        }
        return R.ok(status);
    }

    /** 完整数据：十二章 Markdown + 原始快照 + 数据源错误明细。 */
    @GetMapping("/data/{code}")
    public R<Map<String, Object>> fullData(@PathVariable String code,
                                           @RequestParam(required = false) String date) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            Map<String, Object> result = dataTask.loadData(c, date);
            if (result == null) {
                return R.fail(404, "未找到 " + c + " 的数据，请先调用 collect 采集");
            }
            return R.ok(result);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }
}
