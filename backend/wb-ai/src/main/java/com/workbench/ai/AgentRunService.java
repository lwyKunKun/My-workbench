package com.workbench.ai;

import com.workbench.domain.agent.AgentRun;
import com.workbench.domain.agent.AgentRunRepository;
import com.workbench.domain.memory.MemoryWriter;
import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 主动型 Agent（阶段 D）：
 *   - 手动/事件触发单场景无头运行
 *   - 定时晨间巡检：逐场景读 §〇 → 汇总写 command 记忆
 *
 * 无头运行走 ChatService.headlessRun（完整工具循环 + 会话落库）。
 */
@Service
public class AgentRunService {

    private static final ZoneId SH = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm");

    /** 默认晨间巡检任务（可被调用方覆盖）。 */
    public static final String DEFAULT_PATROL_TASK = """
            你是主动巡检 Agent。请：
            1. 用 readProjectInfo 读本场景 §〇 当前交接
            2. 若绑定了项目目录，用 listProjectFiles 扫一眼根目录是否有异常堆积
            3. 用 3～6 条要点汇报：干到哪、卡点、下一步；事实优先，不写空话
            4. 若 §〇 明显过时且你有新事实，用 refreshHandoff 刷新（≤10 行）
            5. 不要寒暄，不要反问
            """;

    private final ChatService chat;
    private final AgentRunRepository runs;
    private final SceneRepository scenes;
    private final MemoryWriter memoryWriter;

    /** 巡检覆盖的场景 id（逗号分隔）；空=全部场景。 */
    @Value("${workbench.agent.patrol-scenes:}")
    private String patrolScenesCfg;

    /** 无头运行记在哪个用户名下（admin userId，默认 1）。 */
    @Value("${workbench.agent.runner-user-id:1}")
    private Long runnerUserId;

    public AgentRunService(ChatService chat, AgentRunRepository runs,
                           SceneRepository scenes, MemoryWriter memoryWriter) {
        this.chat = chat;
        this.runs = runs;
        this.scenes = scenes;
        this.memoryWriter = memoryWriter;
    }

    public List<AgentRun> recent(String sceneId, int limit) {
        return runs.recent(sceneId, limit);
    }

    /** 手动触发单场景无头运行。 */
    public AgentRun runManual(String sceneId, String task) {
        return execute(sceneId, task == null || task.isBlank() ? DEFAULT_PATROL_TASK : task, "manual");
    }

    /** 事件触发（如新派单到达）—— 与手动同路径，trigger=event。 */
    public AgentRun runEvent(String sceneId, String task) {
        return execute(sceneId, task, "event");
    }

    /** 每天 08:30（上海）晨间巡检。 */
    @Scheduled(cron = "${workbench.agent.patrol-cron:0 30 8 * * *}", zone = "Asia/Shanghai")
    public void scheduledMorningPatrol() {
        morningPatrol();
    }

    /**
     * 晨间巡检：覆盖场景逐个无头跑，汇总写 command/巡检/YYYY-MM-DD.md。
     * 返回汇总文本。
     */
    public String morningPatrol() {
        List<String> targets = patrolSceneIds();
        StringBuilder digest = new StringBuilder();
        LocalDateTime now = LocalDateTime.now(SH);
        digest.append("# 晨间巡检 · ").append(now.format(TS)).append("\n\n");
        digest.append("覆盖场景：").append(String.join("、", targets)).append("\n\n");

        int ok = 0, fail = 0;
        for (String sceneId : targets) {
            digest.append("## ").append(sceneId).append("\n\n");
            try {
                AgentRun r = execute(sceneId, DEFAULT_PATROL_TASK, "schedule");
                digest.append(r.resultText() == null ? "（无输出）" : r.resultText().trim());
                digest.append("\n\n");
                ok++;
            } catch (Exception e) {
                digest.append("⚠ 失败：").append(e.getMessage()).append("\n\n");
                fail++;
            }
        }
        digest.append("---\n成功 ").append(ok).append(" / 失败 ").append(fail).append("\n");

        String path = "command/巡检/" + LocalDate.now(SH) + ".md";
        try {
            memoryWriter.writeText(path, digest.toString());
        } catch (Exception e) {
            // 写失败不阻断；调用方仍能拿到 digest
            digest.append("\n（汇总落盘失败：").append(e.getMessage()).append("）\n");
        }
        return digest.toString();
    }

    private AgentRun execute(String sceneId, String task, String trigger) {
        scenes.findById(sceneId)
                .orElseThrow(() -> new NoSuchElementException("场景不存在: " + sceneId));

        AgentRun running = runs.save(new AgentRun(
                null, sceneId, trigger, task, "running", null, null, null,
                Instant.now(), null));

        try {
            ChatService.HeadlessResult hr = chat.headlessRun(sceneId, task, runnerUserId, true);
            return runs.save(new AgentRun(
                    running.id(), sceneId, trigger, task, "ok",
                    hr.answer(), hr.sessionId(), null,
                    running.startedAt(), Instant.now()));
        } catch (Exception e) {
            return runs.save(new AgentRun(
                    running.id(), sceneId, trigger, task, "error",
                    null, null, e.getMessage(),
                    running.startedAt(), Instant.now()));
        }
    }

    private List<String> patrolSceneIds() {
        if (patrolScenesCfg != null && !patrolScenesCfg.isBlank()) {
            List<String> out = new ArrayList<>();
            for (String p : patrolScenesCfg.split(",")) {
                String id = p.trim();
                if (!id.isEmpty()) out.add(id);
            }
            if (!out.isEmpty()) return out;
        }
        return scenes.findAll().stream().map(Scene::id).sorted().toList();
    }
}
