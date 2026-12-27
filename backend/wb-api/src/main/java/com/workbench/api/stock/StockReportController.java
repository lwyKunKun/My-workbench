package com.workbench.api.stock;

import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

import static com.workbench.api.admin.SecurityUtils.getLoginUser;

/**
 * 个股全维度 AI 报告 API —— 对齐桌面端 report_routes.py 契约，挂 Sa-Token 登录。
 * LLM 走工作台模型中心（AiFeature.STOCK_REPORT），token 计入 pw_ai_usage_log。
 */
@RestController
@RequestMapping("/stock/report")
public class StockReportController {

    private final StockReportService reportService;

    public StockReportController(StockReportService reportService) {
        this.reportService = reportService;
    }

    /** 归档报告列表：支持 date / industry / market / keyword 筛选与分页。 */
    @GetMapping("/list")
    public R<Map<String, Object>> list(@RequestParam(required = false) String date,
                                       @RequestParam(required = false) String industry,
                                       @RequestParam(required = false) String market,
                                       @RequestParam(required = false) String keyword,
                                       @RequestParam(defaultValue = "1") int page,
                                       @RequestParam(defaultValue = "10") int pageSize) {
        getLoginUser();
        try {
            return R.ok(reportService.listReports(date, industry, market, keyword, page, pageSize));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    /** 发起 AI 报告生成：body {refresh?: boolean, modelId?: number}。当日已有报告且非 refresh 直接返回缓存。 */
    @PostMapping("/{code}/generate")
    public R<Map<String, Object>> generate(@PathVariable String code,
                                           @RequestBody(required = false) Map<String, Object> body) {
        Long userId = getLoginUser().getUserId();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        boolean refresh = body != null && Boolean.TRUE.equals(body.get("refresh"));
        Long modelId = body != null ? toPositiveLong(body.get("modelId")) : null;
        try {
            return R.ok(reportService.createTask(c, refresh, modelId, userId));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    /** 报告任务进度（前端每 2.5s 轮询）。 */
    @GetMapping("/{code}/status")
    public R<Map<String, Object>> status(@PathVariable String code) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        Map<String, Object> status = reportService.getTaskStatus(c);
        if (status == null) {
            return R.fail(404, "未找到 " + c + " 的报告任务");
        }
        return R.ok(status);
    }

    /** 单章重试（后台异步执行，前端轮询 status 后重新拉报告）。 */
    @PostMapping("/{code}/chapter/{key}/retry")
    public R<Map<String, Object>> retryChapter(@PathVariable String code, @PathVariable String key) {
        Long userId = getLoginUser().getUserId();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            return R.ok(reportService.retryChapterAsync(c, key, userId));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        } catch (IllegalStateException e) {
            return R.fail(404, e.getMessage());
        }
    }

    /** 报告 Markdown 全文（用于复制/下载导出）。 */
    @GetMapping("/{code}/markdown")
    public R<String> markdown(@PathVariable String code,
                              @RequestParam(required = false) String date) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            Map<String, Object> report = reportService.loadReport(c, date);
            if (report == null) {
                return R.fail(404, "未找到 " + c + " 的报告");
            }
            Object md = report.get("full_markdown");
            return R.ok(md != null ? String.valueOf(md) : "");
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    /** 读取报告；尚未生成返回 data:null（前端据此展示首次生成引导）。 */
    @GetMapping("/{code}")
    public R<Map<String, Object>> report(@PathVariable String code,
                                         @RequestParam(required = false) String date) {
        getLoginUser();
        String c;
        try {
            c = TickerUtil.normTicker(code, true);
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
        try {
            return R.ok(reportService.loadReport(c, date));
        } catch (IllegalArgumentException e) {
            return R.fail(400, e.getMessage());
        }
    }

    private static Long toPositiveLong(Object o) {
        if (o instanceof Number n && n.longValue() > 0) return n.longValue();
        if (o instanceof String s) {
            try {
                long v = Long.parseLong(s.trim());
                return v > 0 ? v : null;
            } catch (Exception ignored) {
                return null;
            }
        }
        return null;
    }
}
