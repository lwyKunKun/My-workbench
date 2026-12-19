package com.workbench.api.web;

import com.workbench.application.dashboard.DashboardService;
import com.workbench.application.doctor.DoctorService;
import com.workbench.application.score.ScorecardsService;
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
    private final String memoryRoot;
    private final String llmModel;
    private final String llmBaseUrl;
    private final String llmKeyMasked;

    public WorkbenchExtraController(DoctorService doctor, DashboardService dashboard,
                                    WeeklyService weekly, ScorecardsService scorecards,
                                    @Value("${workbench.memory-root}") String memoryRoot,
                                    @Value("${spring.ai.openai.chat.options.model}") String llmModel,
                                    @Value("${spring.ai.openai.base-url}") String llmBaseUrl,
                                    @Value("${spring.ai.openai.api-key:}") String apiKey) {
        this.doctor = doctor;
        this.dashboard = dashboard;
        this.weekly = weekly;
        this.scorecards = scorecards;
        this.memoryRoot = memoryRoot;
        this.llmModel = llmModel;
        this.llmBaseUrl = llmBaseUrl;
        // key 永不回显明文（旧系统设置页同款规矩）
        this.llmKeyMasked = apiKey == null || apiKey.length() < 10
                ? "（未配置）" : apiKey.substring(0, 8) + "…";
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

    /** 设置（只读展示；key 永不回显明文）。 */
    @GetMapping("/api/settings")
    public Map<String, Object> settings() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("llm", Map.of(
                "model", llmModel,
                "baseUrl", llmBaseUrl,
                "apiKey", llmKeyMasked));
        m.put("memoryRoot", memoryRoot);
        return m;
    }
}
