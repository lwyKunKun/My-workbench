package com.workbench.api.stock;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

import static com.workbench.api.admin.SecurityUtils.getLoginUser;

/** A股数据看板 · 上游数据源(a-stock-data)更新同步 API（Sa-Token 鉴权，同 /stock）。 */
@RestController
@RequestMapping("/stock/datasource-sync")
public class StockDatasourceSyncController {

    private final StockDatasourceSyncService sync;

    public StockDatasourceSyncController(StockDatasourceSyncService sync) {
        this.sync = sync;
    }

    /** 同步状态 + 数据源健康总览 */
    @GetMapping("/overview")
    public R<Map<String, Object>> overview() {
        getLoginUser();
        return R.ok(sync.overview());
    }

    /** 更新报告（零 token：release notes 摘要 + 变更函数 + 台账映射） */
    @GetMapping("/report")
    public R<Map<String, Object>> report() {
        getLoginUser();
        return R.ok(sync.report());
    }

    /** 立即检查（手动触发一轮版本巡检 + 返回最新总览） */
    @Log(title = "数据源同步立即检查", businessType = "OTHER")
    @PostMapping("/check")
    public R<Map<String, Object>> checkNow() {
        getLoginUser();
        return R.ok(sync.runCheck(true));
    }

    /** 「知道了」：人工完成移植后推进基线 */
    @Log(title = "数据源同步确认基线", businessType = "UPDATE")
    @PostMapping("/acknowledge")
    public R<Map<String, Object>> acknowledge() {
        getLoginUser();
        return R.ok(sync.acknowledge());
    }

    /** AI 移植建议（按模型中心 stock_ds_sync 绑定模型生成，缓存于同版本区间） */
    @Log(title = "数据源同步AI建议", businessType = "OTHER")
    @PostMapping("/ai-advice")
    public R<Map<String, Object>> aiAdvice(@RequestBody(required = false) Map<String, Object> body) {
        Long userId = getLoginUser().getUserId();
        boolean regenerate = body != null && Boolean.TRUE.equals(body.get("regenerate"));
        return R.ok(sync.aiAdvice(regenerate, userId));
    }

    /** 手动触发一轮健康探活 */
    @PostMapping("/health-check")
    public R<Map<String, Object>> healthCheck() {
        getLoginUser();
        return R.ok(sync.probeAll());
    }
}
