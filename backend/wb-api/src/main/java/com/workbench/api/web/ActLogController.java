package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.actlog.ActLogService;
import com.workbench.domain.actlog.ActLog;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class ActLogController {

    private final ActLogService actLogs;

    public ActLogController(ActLogService actLogs) {
        this.actLogs = actLogs;
    }

    /** 进入场景留痕（带操作人归属）。 */
    @PostMapping("/api/actlog/enter-scene")
    public ActLog enterScene(@RequestBody Map<String, String> body, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        String sceneId = body.getOrDefault("sceneId", "");
        if (sceneId.isBlank()) {
            throw new IllegalArgumentException("sceneId 必填");
        }
        return actLogs.enterScene(sceneId, c.userId(), c.isAdmin() ? "admin" : "user");
    }

    /** 最近留痕：user 只看自己的（含无主历史），admin 看全部。 */
    @GetMapping("/api/actlog/recent")
    public List<ActLog> recent(@RequestParam(required = false) String scene,
                               @RequestParam(defaultValue = "50") int limit,
                               Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return actLogs.recent(scene, c.isAdmin() ? null : c.userId(), limit);
    }
}
