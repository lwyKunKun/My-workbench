package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.infra.m4.GitHubRepoEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** GitHub 项目作者更新监控（鉴权走 Sa-Token，与 /github/repo 一致） */
@RestController
@RequestMapping("/github/watch")
public class GitHubWatchController {
    private final GitHubWatchService watch;

    public GitHubWatchController(GitHubWatchService watch) {
        this.watch = watch;
    }

    @GetMapping("/overview")
    public R<Map<String, Object>> overview() {
        SecurityUtils.getLoginUser();
        return R.ok(watch.overview());
    }

    @Log(title = "GitHub 监控配置", businessType = "UPDATE")
    @PutMapping("/config")
    public R<Map<String, Object>> updateConfig(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(watch.updateConfig(body));
    }

    @Log(title = "GitHub 更新立即检查", businessType = "OTHER")
    @PostMapping("/check")
    public R<Map<String, Object>> checkNow() {
        SecurityUtils.getLoginUser();
        return R.ok(watch.runCheck());
    }

    @Log(title = "GitHub 单仓库订阅设置", businessType = "UPDATE")
    @PutMapping("/repos/{id:\\d+}/watch")
    public R<GitHubRepoEntity> updateRepoWatch(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        return R.ok(watch.updateRepoWatch(id, body));
    }

    @Log(title = "GitHub 更新测试推送", businessType = "OTHER")
    @PostMapping("/test-push")
    public R<Map<String, Object>> testPush(@RequestBody(required = false) Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        String url = body != null && body.get("webhookUrl") != null ? String.valueOf(body.get("webhookUrl")) : null;
        String secret = body != null && body.get("webhookSecret") != null ? String.valueOf(body.get("webhookSecret")) : null;
        if (url != null && url.trim().isEmpty()) url = null;
        return R.ok(watch.testPush(url, secret));
    }
}
