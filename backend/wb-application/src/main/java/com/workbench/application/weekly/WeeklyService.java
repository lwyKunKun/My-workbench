package com.workbench.application.weekly;

import com.workbench.application.authority.AuthorityService;
import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;
import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.memory.MemoryWriter;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * 周报素材（翻译旧系统「周日 23:50 launchd 触发 POST /weekly」的机制 → Spring @Scheduled）。
 * 聚合上周 acts/writes/dispatch 写 memory/review/_周报素材.md；
 * AI 总结不在此做——进「自我复盘」场景让 agent 出周报（它有读工具）。
 */
@Service
public class WeeklyService {

    private static final DateTimeFormatter CN = DateTimeFormatter.ofPattern("yyyy/MM/dd");

    private final ActLogRepository actLogs;
    private final AuthorityService authority;
    private final DispatchRepository dispatches;
    private final SceneRepository scenes;
    private final MemoryWriter writer;

    public WeeklyService(ActLogRepository actLogs, AuthorityService authority,
                         DispatchRepository dispatches, SceneRepository scenes, MemoryWriter writer) {
        this.actLogs = actLogs;
        this.authority = authority;
        this.dispatches = dispatches;
        this.scenes = scenes;
        this.writer = writer;
    }

    /** 周日 23:50（Asia/Shanghai）。 */
    @Scheduled(cron = "0 50 23 * * SUN", zone = "Asia/Shanghai")
    public void scheduledBuild() {
        buildMaterial();
    }

    /** 聚合最近 7 天，写素材文件。返回写痕信息。 */
    public String buildMaterial() {
        ZoneId sh = ZoneId.of("Asia/Shanghai");
        LocalDate end = LocalDate.now(sh);
        LocalDate start = end.minusDays(6);
        java.time.Instant from = start.atStartOfDay(sh).toInstant();

        List<ActLog> acts = actLogs.recent(null, null, 5000).stream()
                .filter(a -> a.ts().isAfter(from)).toList();

        // 按场景汇总：条数 + 动作分布
        Map<String, Map<String, Integer>> byScene = new TreeMap<>();
        for (ActLog a : acts) {
            byScene.computeIfAbsent(a.sceneId() == null ? "(无场景)" : a.sceneId(),
                    k -> new LinkedHashMap<>())
                    .merge(a.action(), 1, Integer::sum);
        }

        StringBuilder md = new StringBuilder();
        md.append("# 每周复盘 · 素材（工作台自动聚合 ").append(LocalDateTime.now(sh)
                        .format(DateTimeFormatter.ofPattern("MM-dd HH:mm"))).append("）\n\n");
        md.append("（写作规矩：日期一律写 年/月/日）\n\n");
        md.append("## 本周窗口\n").append(start.format(CN)).append(" – ")
                .append(end.format(CN)).append("（近 7 天）。来源：全场景留痕 / 写痕 / 派单台账。\n\n");

        md.append("## 按场景汇总（本周共 ").append(acts.size()).append(" 条留痕）\n");
        for (var e : byScene.entrySet()) {
            int total = e.getValue().values().stream().mapToInt(Integer::intValue).sum();
            String top = e.getValue().entrySet().stream()
                    .sorted((a, b) -> b.getValue() - a.getValue())
                    .limit(4)
                    .map(en -> en.getKey() + "×" + en.getValue())
                    .reduce((a, b) -> a + " / " + b).orElse("");
            md.append("- ").append(sceneName(e.getKey())).append("（").append(e.getKey())
                    .append("）：").append(total).append(" 条 —— ").append(top).append('\n');
        }

        md.append("\n## 写痕（本周 ").append(authority.recentWrites(null, 500).stream()
                .filter(w -> w.ts().isAfter(from)).count()).append(" 条）\n");
        authority.recentWrites(null, 50).stream().filter(w -> w.ts().isAfter(from))
                .forEach(w -> md.append("- `").append(w.ts().atZone(sh)
                                .format(DateTimeFormatter.ofPattern("HH:mm")))
                        .append("` [").append(w.result()).append("] ").append(w.relPath()).append('\n'));

        md.append("\n## 派单\n");
        dispatches.list(null, 100).forEach(o -> md.append("- [").append(o.status()).append("] ")
                .append(o.topic()).append("（").append(o.fromScene()).append(" → ")
                .append(o.toScene()).append("，").append(o.hash()).append("）\n"));

        String relPath = "review/_周报素材.md";
        int bytes = writer.writeText(relPath, md.toString());
        return "✓ 周报素材已生成 " + relPath + "（" + bytes + " 字节）。到「自我复盘」场景让 AI 出周报";
    }

    private String sceneName(String id) {
        return scenes.findById(id).map(s -> s.name()).orElse(id);
    }
}
