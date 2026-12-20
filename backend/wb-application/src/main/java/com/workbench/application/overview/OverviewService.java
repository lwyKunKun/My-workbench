package com.workbench.application.overview;

import com.workbench.application.authority.AuthorityService;
import com.workbench.application.dashboard.DashboardService;
import com.workbench.application.dispatch.DispatchService;
import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;
import com.workbench.domain.authority.AuthorityRepository;
import com.workbench.domain.dispatch.DispatchOrder;
import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.idea.IdeaRepository;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 总览 · 驾驶舱（复刻旧工作台「总览」页的语义）：
 *   ① 机主总览条 —— 全局状态一行 + 问题芯片 + 「现在该做什么」自动诊断
 *   ② 角色状态卡 —— 每场景一张：正在干什么（=§〇 交接第一行）/ 状态 / 芯片
 * 数据全部现算零 token。
 */
@Service
public class OverviewService {

    public record SceneSummary(
            String id, String name, String icon, String category, String duty,
            int memoryFiles, long actsToday, long actsTotal, String lastActiveAt,
            String lastAction, String state, String doing, int openOrders, boolean sec0Over
    ) {
    }

    /** 「现在该做什么」的一条。level：bad 最急 / warn / info。 */
    public record TodoItem(String level, String what, String how, String gotoScene) {
    }

    private final SceneRepository scenes;
    private final ActLogRepository actLogs;
    private final MemoryReader memory;
    private final DashboardService dashboard;
    private final DispatchService dispatchService;
    private final DispatchRepository dispatches;
    private final IdeaRepository ideas;
    private final AuthorityRepository authorityRepo;
    private final String llmKey;

    public OverviewService(SceneRepository scenes, ActLogRepository actLogs,
                           MemoryReader memory, DashboardService dashboard,
                           DispatchService dispatchService, DispatchRepository dispatches,
                           IdeaRepository ideas, AuthorityRepository authorityRepo,
                           @Value("${spring.ai.openai.api-key:}") String llmKey) {
        this.scenes = scenes;
        this.actLogs = actLogs;
        this.memory = memory;
        this.dashboard = dashboard;
        this.dispatchService = dispatchService;
        this.dispatches = dispatches;
        this.ideas = ideas;
        this.authorityRepo = authorityRepo;
        this.llmKey = llmKey == null ? "" : llmKey.trim();
    }

    public Map<String, Object> overview(Long userId) {
        Instant todayStart = LocalDate.now().atStartOfDay(ZoneId.of("Asia/Shanghai")).toInstant();
        List<ActLog> recent = actLogs.recent(null, userId, 5000);

        List<SceneSummary> roster = scenes.findAll().stream()
                .map(s -> summarize(s, recent, todayStart))
                .sorted((a, b) -> Long.compare(b.actsToday(), a.actsToday()))
                .toList();

        Map<String, Object> cockpit = new LinkedHashMap<>();
        cockpit.put("gate", gate());
        cockpit.put("chips", chips(userId));
        cockpit.put("todo", buildTodo(roster));
        cockpit.put("roster", roster);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("stats", dashboard.stats());
        m.put("scenes", roster);
        m.put("recentActs", recent.stream().limit(20).toList());
        m.put("cockpit", cockpit);
        return m;
    }

    /* ── ② 角色状态卡 ─────────────────────────────────────────── */

    private SceneSummary summarize(Scene s, List<ActLog> recent, Instant todayStart) {
        List<ActLog> mine = recent.stream().filter(a -> s.id().equals(a.sceneId())).toList();
        int files = countFiles(memory.tree(s.id(), 3).orElse(null));
        String lastTs = mine.stream().map(ActLog::ts).max(Instant::compareTo).map(Instant::toString).orElse("");
        String lastAction = mine.stream()
                .reduce((a, b) -> a.ts().isAfter(b.ts()) ? a : b)
                .map(ActLog::action).orElse("");

        long hoursSince = lastTs.isEmpty() ? Long.MAX_VALUE
                : Duration.between(Instant.parse(lastTs), Instant.now()).toHours();
        String state = hoursSince <= 24 ? "on" : hoursSince <= 24 * 7 ? "idle" : "off";

        String sec0 = sec0FirstLine(s.id());
        return new SceneSummary(
                s.id(), s.name(), s.icon(), s.category(), s.duty(),
                files,
                mine.stream().filter(a -> a.ts().isAfter(todayStart)).count(),
                mine.size(),
                lastTs, lastAction, state, sec0,
                openOrdersOf(s.id()),
                sec0Bytes(s.id()) > 4096);
    }

    /** 「正在干什么」= 项目信息.md 的 §〇 交接里有实际内容的第一行（跳过「干到哪儿：」这类空标签行）。 */
    private String sec0FirstLine(String sceneId) {
        String md = memory.readText(sceneId + "/项目信息.md").orElse("");
        boolean inSec0 = false;
        for (String line : md.split("\n")) {
            if (line.startsWith("## ")) {
                if (line.startsWith("## §〇")) { inSec0 = true; continue; }
                if (inSec0) break;
            }
            if (!inSec0 || line.isBlank() || line.startsWith("（") || line.startsWith(">")) {
                continue;
            }
            String content = line.replaceFirst("^[-*\\d.\\s]+", "").trim();
            // 空标签行（如「现在干到哪儿：」——冒号后没内容）不是状态，继续找
            if (content.endsWith("：") || content.endsWith(":")) continue;
            if (!content.isEmpty()) return content;
        }
        return "";
    }

    private long sec0Bytes(String sceneId) {
        String md = memory.readText(sceneId + "/项目信息.md").orElse("");
        boolean inSec0 = false;
        int bytes = 0;
        for (String line : md.split("\n")) {
            if (line.startsWith("## ")) {
                if (line.startsWith("## §〇")) { inSec0 = true; continue; }
                if (inSec0) break;
            }
            if (inSec0) bytes += line.getBytes().length + 1;
        }
        return bytes;
    }

    private int openOrdersOf(String sceneId) {
        return (int) dispatches.list(sceneId, 200).stream()
                .filter(o -> sceneId.equals(o.toScene()) && "open".equals(o.status()))
                .count();
    }

    /* ── ① 机主总览条：负载 + 问题芯片 + 现在该做什么 ─────────── */

    private Map<String, Object> gate() {
        DispatchService.GateVerdict g = dispatchService.gateVerdict();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("verdict", g.verdict());
        m.put("cpu", Math.round(g.cpu() * 100));
        m.put("mem", Math.round(g.mem() * 100));
        m.put("text", g.text());
        return m;
    }

    private List<Map<String, Object>> chips(Long userId) {
        List<Map<String, Object>> list = new ArrayList<>();
        int pending = authorityRepo.findPending(null).size();
        chip(list, "pendingPermission", pending, "个写入等你批准", "err", "✓ 无待批写入");
        int open = (int) dispatches.list(null, 200).stream()
                .filter(o -> "open".equals(o.status())).count();
        chip(list, "openDispatch", open, "个派单没回执", "err", "✓ 派单都有回音");
        long denied = authorityRepo.recentWriteLogs(null, 200).stream()
                .filter(w -> "denied".equals(w.result())).count();
        chip(list, "deniedWrites", denied, "次写入被权限门拒绝", "err", "✓ 无越界写入");
        int openIdeas = (int) ideas.filter(null, null, userId).stream().filter(i -> "新想法".equals(i.status()) || "跟进中".equals(i.status())).count();
        chip(list, "openIdea", openIdeas, "个想法待处理", "", "✓ 想法库清爽");
        return list;
    }

    /** 供 Controller 使用。 */
    public List<Map<String, Object>> chipsFor(Long userId) {
        return chips(userId);
    }

    private void chip(List<Map<String, Object>> list, String key, long n,
                      String unit, String badLevel, String okText) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("n", n);
        m.put("unit", unit);
        m.put("level", n > 0 && !badLevel.isEmpty() ? badLevel : "ok");
        m.put("text", n > 0 ? n + " " + unit : okText);
        list.add(m);
    }

    private List<TodoItem> buildTodo(List<SceneSummary> roster) {
        List<TodoItem> todo = new ArrayList<>();

        if (llmKey.isEmpty()) {
            todo.add(new TodoItem("bad", "LLM 没配置（DEEPSEEK_API_KEY 缺失）",
                    "在 .env 里配上 key 后重启后端，AI 会话才能用", null));
        }
        DispatchService.GateVerdict g = dispatchService.gateVerdict();
        if ("stop".equals(g.verdict())) {
            todo.add(new TodoItem("bad", g.message(), "别派活，先等机器缓过来", null));
        } else if ("warn".equals(g.verdict())) {
            todo.add(new TodoItem("warn", g.message(), "暂停派单；重活降并发", null));
        }

        for (var r : roster) {
            if (openOrdersOf(r.id()) > 0) {
                todo.add(new TodoItem("warn",
                        "「" + r.name() + "」有 " + r.openOrders() + " 张派单没回执",
                        "回执要带：结论 + 落盘路径；去派单板处理", r.id()));
            }
            if (r.sec0Over()) {
                todo.add(new TodoItem("warn",
                        "「" + r.name() + "」的 §〇 交接超 4KB",
                        "拆分或覆盖写，别追加", r.id()));
            }
            if (memory.readText(r.id() + "/身份卡.md").isEmpty()) {
                todo.add(new TodoItem("bad",
                        "场景「" + r.name() + "」缺身份卡",
                        "补 身份卡.md（我是谁/干什么/能碰什么），AI 开场靠它定人格", r.id()));
            } else if (memory.readText(r.id() + "/项目信息.md").isEmpty()) {
                todo.add(new TodoItem("bad",
                        "场景「" + r.name() + "」缺项目信息",
                        "补 项目信息.md（§〇 开场交接在此）", r.id()));
            } else if (r.doing() == null || r.doing().isEmpty()) {
                todo.add(new TodoItem("info",
                        "「" + r.name() + "」的 §〇 交接还没写",
                        "让 AI 干完活时把「现在干到哪」刷新进 §〇", r.id()));
            }
        }

        long denied = authorityRepo.recentWriteLogs(null, 200).stream()
                .filter(w -> "denied".equals(w.result())).count();
        if (denied > 0) {
            todo.add(new TodoItem("bad", denied + " 次写入被权限门拒绝",
                    "看是谁动了谁的地盘（写痕面板）", null));
        }
        int pending = authorityRepo.findPending(null).size();
        if (pending > 0) {
            todo.add(new TodoItem("warn", pending + " 个写入等你批准",
                    "右下角权限卡，批准或拒绝", null));
        }
        if (todo.isEmpty()) {
            todo.add(new TodoItem("info", "✓ 没有急事",
                    "机器能接活，活都有人认领，也没人越界", null));
        }
        return todo;
    }

    /** 给 Controller 补芯片（userId 语义：admin 全局 / user 自己）。 */
    public List<Map<String, Object>> chipsOf(Long userId) {
        return chips(userId);
    }

    private static int countFiles(MemoryReader.FileNode n) {
        if (n == null) return 0;
        int sum = n.dir() ? 0 : 1;
        for (MemoryReader.FileNode c : n.children()) sum += countFiles(c);
        return sum;
    }
}
