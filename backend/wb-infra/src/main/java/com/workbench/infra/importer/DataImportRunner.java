package com.workbench.infra.importer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;
import com.workbench.domain.dispatch.DispatchOrder;
import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.IdeaRepository;
import com.workbench.domain.score.Scorecard;
import com.workbench.domain.score.ScorecardRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/**
 * 历史数据导入器（阶段 4）—— 旧系统存量数据搬进 PG。
 * 是否导过以 import_marks 表为准（业务表里有运行期数据，表空判断不可靠）。
 * 每个数据源独立容错：一个失败不影响其余，错误进日志。
 */
@Component
public class DataImportRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataImportRunner.class);
    private static final DateTimeFormatter CN_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final ActLogRepository actLogs;
    private final DispatchRepository dispatches;
    private final IdeaRepository ideas;
    private final ScorecardRepository scorecards;
    private final com.workbench.domain.scene.SceneRepository scenesU;
    private final com.workbench.domain.panel.PanelRepository panelsRepo;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${workbench.import.legacy-dir}")
    private String legacyDir;

    public DataImportRunner(ActLogRepository actLogs, DispatchRepository dispatches,
                            IdeaRepository ideas, ScorecardRepository scorecards,
                            com.workbench.domain.scene.SceneRepository scenesU,
                            com.workbench.domain.panel.PanelRepository panelsRepo,
                            JdbcTemplate jdbc) {
        this.actLogs = actLogs;
        this.dispatches = dispatches;
        this.ideas = ideas;
        this.scorecards = scorecards;
        this.scenesU = scenesU;
        this.panelsRepo = panelsRepo;
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        Path root = Path.of(legacyDir.replaceFirst("^~", System.getProperty("user.home")));
        if (!Files.isDirectory(root)) {
            return;
        }
        runOne("acts");
        runOne("dispatch");
        runOne("ideas");
        runOne("scorecards");
        runOne("project_roots");
    }

    private void runOne(String source) {
        java.util.List<Integer> marks = jdbc.queryForList(
                "select count(*) from import_marks where source = ?", Integer.class, source);
        if (!marks.isEmpty() && marks.getFirst() > 0) {
            return;
        }
        try {
            int rows = 0;
            switch (source) {
                case "acts" -> rows = importActs(root());
                case "dispatch" -> rows = importDispatches(root());
                case "ideas" -> rows = importIdeas(root());
                case "scorecards" -> rows = importScorecards(root());
                case "project_roots" -> rows = importProjectRoots(root());
                default -> { }
            }
            jdbc.update("insert into import_marks(source, rows) values (?, ?)", source, rows);
            log.info("旧数据导入 {}: {} 行", source, rows);
        } catch (Exception e) {
            log.error("旧数据导入 {} 失败（下次启动重试）", source, e);
        }
    }

    private Path root() {
        return Path.of(legacyDir.replaceFirst("^~", System.getProperty("user.home")));
    }

    private int importActs(Path root) throws Exception {
        Path actsDir = root.resolve("data/acts");
        if (!Files.isDirectory(actsDir)) return 0;
        List<ActLog> batch = new ArrayList<>();
        try (Stream<Path> files = Files.list(actsDir)) {
            for (Path f : files.filter(p -> p.toString().endsWith(".jsonl")).toList()) {
                for (String line : Files.readAllLines(f)) {
                    if (line.isBlank()) continue;
                    JsonNode n = mapper.readTree(line);
                    Instant ts = n.hasNonNull("ts") ? Instant.parse(n.get("ts").asText())
                            : Instant.ofEpochMilli(n.path("at").asLong());
                    batch.add(new ActLog(null, ts, n.path("scene").asText(null),
                            null,  // 历史导入数据无归属（admin 可见）
                            n.path("actor").asText("user"), n.path("action").asText(""),
                            n.path("target").asText(""), n.path("detail").asText(""),
                            n.path("result").asText("ok")));
                }
            }
        }
        for (ActLog a : batch) actLogs.append(a);
        return batch.size();
    }

    private int importDispatches(Path root) throws Exception {
        Path f = root.resolve("data/dispatch-ledger.jsonl");
        if (!Files.isRegularFile(f)) return 0;
        int count = 0;
        for (String line : Files.readAllLines(f)) {
            if (line.isBlank()) continue;
            JsonNode n = mapper.readTree(line);
            Instant created = parseCn(n.path("at").asText(null));
            JsonNode ack = n.path("ack");
            boolean acked = ack.isObject();
            dispatches.save(new DispatchOrder(
                    n.path("hash").asText(),
                    n.path("topic").asText(""),
                    n.path("from").asText(""),
                    n.path("to").asText(""),
                    n.path("kind").asText("派单"),
                    n.path("body").asText(""),
                    acked ? "acked" : "closed",
                    acked ? ack.path("conclusion").asText("") : null,
                    acked ? ack.path("path").asText("") : null,
                    acked ? parseCn(ack.path("at").asText(null)) : null,
                    created));
            count++;
        }
        return count;
    }

    private int importIdeas(Path root) throws Exception {
        Path f = root.resolve("memory/ideas/想法库.json");
        if (!Files.isRegularFile(f)) return 0;
        int count = 0;
        for (JsonNode r : mapper.readTree(f.toFile()).path("rows")) {
            Instant created = r.hasNonNull("createdAt")
                    ? Instant.ofEpochMilli(r.get("createdAt").asLong()) : Instant.now();
            List<String> tags = new ArrayList<>();
            r.path("tags").forEach(t -> tags.add(t.asText()));
            java.util.List<com.workbench.domain.idea.Idea.IdeaRound> rounds = new java.util.ArrayList<>();
            if (r.path("rounds").isArray()) {
                for (var rd : r.path("rounds")) {
                    rounds.add(new com.workbench.domain.idea.Idea.IdeaRound(
                            rd.path("at").asLong(0L),
                            rd.path("user").asText(""),
                            rd.path("ai").asText("")));
                }
            }
            Instant adviceAt = r.hasNonNull("adviceAt") && r.get("adviceAt").asLong(0) > 0
                    ? Instant.ofEpochMilli(r.get("adviceAt").asLong()) : null;
            ideas.save(new Idea(null, null, r.path("text").asText(""),
                    String.join("、", tags), mapIdeaStatus(r.path("status").asText("")),
                    r.path("advice").asText(""), adviceAt, rounds, created, created));
            count++;
        }
        return count;
    }

    private int importScorecards(Path root) throws Exception {
        Path f = root.resolve("memory/partner/评分卡.json");
        if (!Files.isRegularFile(f)) return 0;
        int count = 0;
        for (JsonNode r : mapper.readTree(f.toFile()).path("rows")) {
            Instant created = r.hasNonNull("createdAt")
                    ? Instant.ofEpochMilli(r.get("createdAt").asLong()) : Instant.now();
            scorecards.save(new Scorecard(r.path("id").asLong(),
                    r.path("name").asText("未命名"),
                    r.path("hard").toString(), r.path("red").toString(),
                    r.path("bonus").toString(), created, created));
            count++;
        }
        return count;
    }

    /** 场景绑定的项目目录：旧 json 的 projectRoot → scenes.project_root + project 面板。 */
    private int importProjectRoots(Path root) throws Exception {
        Path dir = root.resolve("scenarios");
        if (!Files.isDirectory(dir)) return 0;
        int count = 0;
        try (Stream<Path> files = Files.list(dir)) {
            for (Path f : files.filter(x -> x.toString().endsWith(".json"))
                    .filter(x -> !x.getFileName().toString().startsWith("_")).toList()) {
                JsonNode j = mapper.readTree(f.toFile());
                String pr = j.path("projectRoot").asText("").trim();
                if (pr.isEmpty()) continue;
                String id = j.path("id").asText("");
                scenesU.updateProjectRoot(id, pr);
                // 给该场景插一块「项目目录」面板（没有才插）
                if (panelsRepo.findByScene(id).stream().noneMatch(p -> "project".equals(p.type()))) {
                    panelsRepo.saveAll(List.of(new com.workbench.domain.panel.Panel(null, id,
                            id + "-project", "项目目录", "真实盘 · 绑定目录", "project",
                            null, null, 2, null, "{}", 250)));
                }
                count++;
            }
        }
        return count;
    }

    /** 旧状态是中文自由文本 → open/done/dropped。 */
    private static String mapIdeaStatus(String s) {
        if (s == null || s.isBlank()) return "新想法";
        String t = s.trim();
        if (t.contains("完成") || t.contains("落地") || t.contains("转交") || t.equals("done") || t.equals("已转交")) {
            return "已转交";
        }
        if (t.contains("放弃") || t.equals("dropped") || t.equals("drop")) return "放弃";
        if (t.contains("跟进") || t.equals("doing") || t.equals("follow")) return "跟进中";
        if (t.contains("新") || t.equals("open") || t.equals("新想法")) return "新想法";
        return t;
    }
    private static String mapIdeaStatus_UNUSED_OLD(String s) {
        if (s == null) return "open";
        if (s.contains("完成") || s.contains("落地") || s.contains("转交") || s.contains("做")) {
            return "done";
        }
        if (s.contains("放弃") || s.contains("不")) return "dropped";
        return "open";
    }

    private static Instant parseCn(String s) {
        if (s == null || s.isBlank()) return Instant.now();
        try {
            return LocalDateTime.parse(s, CN_TIME).atZone(ZoneId.of("Asia/Shanghai")).toInstant();
        } catch (Exception e) {
            return Instant.now();
        }
    }
}
