package com.workbench.api.web;

import com.workbench.ai.AgentRunService;
import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.domain.agent.AgentRun;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/** 主动型 Agent：无头运行 / 晨间巡检 / 运行留痕。仅管理员。 */
@RestController
public class AgentController {

    private final AgentRunService agents;

    public AgentController(AgentRunService agents) {
        this.agents = agents;
    }

    /** 最近运行记录。 */
    @GetMapping("/api/agent/runs")
    public List<AgentRun> runs(@RequestParam(required = false) String scene,
                               @RequestParam(defaultValue = "30") int limit,
                               Authentication auth) {
        requireAdmin(auth);
        return agents.recent(scene, limit);
    }

    /**
     * 手动触发单场景无头运行。
     * body: { "sceneId": "wuyefei", "task": "可选；缺省用巡检模板" }
     * 同步等待结果（可能数十秒）。
     */
    @PostMapping("/api/agent/run")
    public AgentRun run(@RequestBody Map<String, String> body, Authentication auth) {
        requireAdmin(auth);
        String sceneId = body.getOrDefault("sceneId", "").trim();
        if (sceneId.isEmpty()) {
            throw new IllegalArgumentException("sceneId 必填");
        }
        return agents.runManual(sceneId, body.get("task"));
    }

    /**
     * 手动触发晨间巡检（全场景）。异步启动，立即返回 accepted；
     * 结果写 command/巡检/当日.md，也可稍后查 /api/agent/runs。
     */
    @PostMapping("/api/agent/patrol")
    public Map<String, Object> patrol(Authentication auth) {
        requireAdmin(auth);
        CompletableFuture.runAsync(agents::morningPatrol);
        return Map.of("accepted", true, "note", "巡检已在后台启动，结果写入 command/巡检/当日.md");
    }

    private static void requireAdmin(Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("仅管理员可操作");
        }
    }
}
