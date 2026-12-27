package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 模型上新监控：供应商 /models 定时巡检、新模型推送、一键入库（鉴权走 Sa-Token，与 /ai/model 一致） */
@RestController
@RequestMapping("/ai/model-watch")
public class AiModelWatchController {
    private final AiModelWatchService watch;

    public AiModelWatchController(AiModelWatchService watch) {
        this.watch = watch;
    }

    @GetMapping("/overview")
    public R<Map<String, Object>> overview() {
        SecurityUtils.getLoginUser();
        return R.ok(watch.overview());
    }

    @Log(title = "模型上新监控配置", businessType = "UPDATE")
    @PutMapping("/config")
    public R<Map<String, Object>> updateConfig(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(watch.updateConfig(body));
    }

    @Log(title = "模型上新立即检查", businessType = "OTHER")
    @PostMapping("/check")
    public R<Map<String, Object>> checkNow() {
        SecurityUtils.getLoginUser();
        return R.ok(watch.runCheck());
    }

    @GetMapping("/releases")
    public TableDataInfo<Map<String, Object>> releases(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "50") int pageSize) {
        SecurityUtils.getLoginUser();
        return watch.pageReleases(status, pageNum, pageSize);
    }

    /** 铃铛启动注水与未读角标用：未读数量 + 前 20 条未读记录 */
    @GetMapping("/unread")
    public R<Map<String, Object>> unread() {
        SecurityUtils.getLoginUser();
        return R.ok(watch.unreadSummary());
    }

    @PutMapping("/read")
    public R<Void> markRead(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        boolean all = body != null && Boolean.TRUE.equals(body.get("all"));
        List<Long> ids = null;
        if (body != null && body.get("ids") instanceof List<?> raw) {
            ids = raw.stream().filter(v -> v != null).map(v -> Long.valueOf(String.valueOf(v))).toList();
        }
        watch.markRead(ids, all);
        return R.ok();
    }

    @Log(title = "新模型一键入库", businessType = "INSERT")
    @PostMapping("/{id:\\d+}/import")
    public R<Map<String, Object>> importRelease(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(watch.importRelease(id));
    }

    @PutMapping("/{id:\\d+}/ignore")
    public R<Map<String, Object>> ignoreRelease(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(watch.ignoreRelease(id));
    }

    @Log(title = "模型上新测试推送", businessType = "OTHER")
    @PostMapping("/test-push")
    public R<Map<String, Object>> testPush(@RequestBody(required = false) Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        String url = body != null && body.get("webhookUrl") != null ? String.valueOf(body.get("webhookUrl")) : null;
        String secret = body != null && body.get("webhookSecret") != null ? String.valueOf(body.get("webhookSecret")) : null;
        if (url != null && url.trim().isEmpty()) url = null; // 空串表示未填写外部地址，只测站内
        return R.ok(watch.testPush(url, secret));
    }
}
