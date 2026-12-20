package com.workbench.api.web;

import com.workbench.application.dashboard.DashboardService;
import com.workbench.application.doctor.DoctorService;
import com.workbench.application.score.ScorecardsService;
import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.settings.LlmSettingsService;
import org.springframework.security.core.Authentication;
import com.workbench.application.weekly.WeeklyService;
import com.workbench.domain.score.Scorecard;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 阶段 4 汇总接口：体检 / 仪表盘 / 周报 / 评分卡 / 设置。 */
@RestController
public class WorkbenchExtraController {

    private final DoctorService doctor;
    private final DashboardService dashboard;
    private final WeeklyService weekly;
    private final ScorecardsService scorecards;
    private final LlmSettingsService llmSettings;
    private final String memoryRoot;

    public WorkbenchExtraController(DoctorService doctor, DashboardService dashboard,
                                    WeeklyService weekly, ScorecardsService scorecards,
                                    LlmSettingsService llmSettings,
                                    @Value("${workbench.memory-root}") String memoryRoot) {
        this.doctor = doctor;
        this.dashboard = dashboard;
        this.weekly = weekly;
        this.scorecards = scorecards;
        this.llmSettings = llmSettings;
        this.memoryRoot = memoryRoot;
    }

    @GetMapping("/api/doctor/{scene}")
    public List<DoctorService.CheckItem> doctor(@PathVariable String scene) {
        return doctor.checkScene(scene);
    }

    @GetMapping("/api/dashboard")
    public Map<String, Object> dashboard() {
        return dashboard.stats();
    }

    /** 手动生成周报素材（定时任务周日 23:50 自动跑）。 */
    @PostMapping("/api/review/weekly")
    public Map<String, Object> weekly() {
        return Map.of("result", weekly.buildMaterial());
    }

    @GetMapping("/api/scorecards")
    public List<Scorecard> scorecards() {
        return scorecards.list();
    }

    @PostMapping("/api/scorecards")
    public Scorecard createCard(@RequestBody Map<String, String> body) {
        return scorecards.create(body.getOrDefault("name", "未命名"));
    }

    @PostMapping("/api/scorecards/{id}")
    public Scorecard updateCard(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return scorecards.update(id, body.get("name"), body.get("hard"),
                body.get("red"), body.get("bonus"));
    }

    @DeleteMapping("/api/scorecards/{id}")
    public Map<String, Object> deleteCard(@PathVariable Long id) {
        scorecards.delete(id);
        return Map.of("deleted", id);
    }

    /** 设置展示（key 永不回显明文）。 */
    @GetMapping("/api/settings")
    public Map<String, Object> settings() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("llm", llmSettings.display());
        m.put("memoryRoot", memoryRoot);
        return m;
    }

    /** 更新模型覆盖（立即生效）。空串=清除覆盖回落默认。 */
    @PostMapping("/api/settings")
    public Map<String, Object> updateSettings(@RequestBody Map<String, String> body,
                                              Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("仅管理员可改配置");
        }
        llmSettings.updateModel(body.getOrDefault("model", ""));
        return Map.of("updated", true);
    }
}
