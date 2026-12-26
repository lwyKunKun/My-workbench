package com.workbench.api.admin;

import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * AI 用量统计接口。今日面板口径为全局汇总（摄取/GitHub 同步等系统级调用也能计入），
 * 表内 user_id 留档便于日后按人过滤。
 */
@RestController
@RequestMapping("/ai/usage")
public class AiUsageController {

    private final AiUsageService usageService;

    public AiUsageController(AiUsageService usageService) {
        this.usageService = usageService;
    }

    @GetMapping("/today")
    public R<Map<String, Object>> today() {
        SecurityUtils.getLoginUser();
        return R.ok(usageService.todayStats());
    }
}
