package com.workbench.application.authority;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.domain.authority.Authority;
import com.workbench.domain.authority.AuthorityRepository;
import com.workbench.domain.authority.PermissionRequest;
import com.workbench.domain.authority.WriteLog;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.memory.MemoryWriter;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * 修改权分档（翻译自旧系统 authority.mjs，规则语义对齐 territory.json）：
 *
 *   A 档：规则文件（_共享记忆/ 下四份规矩）—— 只有规则负责人（command）能写，且需人批准
 *   B 档：共享板（_待办.md / _跨场景通知.md / _回执/**）—— 可写但必须人批准
 *   C 档：记忆仓库之外（工具与运行时区）—— 物理拒绝（MemoryWriter 越界防线）
 *   D 档：自己的地盘（memory/{我}/...）—— 直接写，留痕
 *   E 档：别人的地盘 —— 禁写，引导走派单
 *
 * 一切写入（含 D 档）都落 write_logs。
 */
@Service
public class AuthorityService {

    public record WriteOutcome(
            boolean executed,        // 是否已经真的写入
            String requestId,        // 需批准时返回申请 id
            String tier,
            String message           // 给 agent 的回话
    ) {
        static WriteOutcome done(String tier, String msg) { return new WriteOutcome(true, null, tier, msg); }
        static WriteOutcome pending(String id, String tier, String msg) { return new WriteOutcome(false, id, tier, msg); }
        static WriteOutcome refused(String tier, String msg) { return new WriteOutcome(false, null, tier, msg); }
    }

    private static final String RULE_OWNER = "command";
    private static final List<String> RULE_FILES = List.of(
            "_共享记忆/AGENTS.md", "_共享记忆/派单机制.md", "_共享记忆/GPU优先.md", "_共享记忆/修改权分档.md");
    private static final List<String> BOARD_PATHS = List.of(
            "_共享记忆/_待办.md", "_共享记忆/_跨场景通知.md", "_共享记忆/_回执/");
    private static final String SHARED_DIR = "_共享记忆/";

    private final AuthorityRepository repo;
    private final MemoryReader reader;
    private final MemoryWriter writer;
    private final ObjectMapper mapper = new ObjectMapper();

    public AuthorityService(AuthorityRepository repo, MemoryReader reader, MemoryWriter writer) {
        this.repo = repo;
        this.reader = reader;
        this.writer = writer;
    }

    /** 分档判定（路径相对 MEMORY_ROOT，如 "invest/项目记忆/x.md"）。 */
    public Authority check(String sceneId, String relPath) {
        String path = normalize(relPath);
        if (path == null || path.isBlank() || path.startsWith("..") || path.startsWith("/")) {
            return Authority.deny("C", "路径非法（必须相对记忆仓库，且不得越界）");
        }
        if (RULE_FILES.contains(path)) {
            if (RULE_OWNER.equals(sceneId)) {
                return Authority.needApproval("A", "规则文件归你（规则负责人）管；改前过一道确认，改完同步给其他场景");
            }
            return Authority.deny("A", "这是规则文件，归「" + RULE_OWNER + "」管。你不能改，只能派单/提请求");
        }
        if (BOARD_PATHS.stream().anyMatch(p -> path.equals(p) || (p.endsWith("/") && path.startsWith(p)))) {
            return Authority.needApproval("B", "共享板是大家的账本，写入前过一道确认（防误写）");
        }
        if (path.startsWith(SHARED_DIR)) {
            return Authority.deny("C", "共享记忆下未登记的路径，按保守口径：不许动；要改先提请求给规则负责人");
        }
        if (path.startsWith(sceneId + "/")) {
            return Authority.allowDirect("你自己的地盘，直接写（已留写痕）");
        }
        if (path.contains("/")) {
            String owner = path.substring(0, path.indexOf('/'));
            if (!"_共享记忆".equals(owner)) {
                return Authority.deny("E", "这是「" + owner + "」的地盘，一个字都不许写——直接写会污染对方的判断；如需协作请派单给 " + owner);
            }
        }
        return Authority.deny("C", "路径未登记在任何场景地盘：保守起见不许动");
    }

    /**
     * 写工具的统一入口：判档 → D 直写 / B·A 发申请 / 拒档回话。
     */
    public WriteOutcome requestWrite(String sessionId, String sceneId,
                                     String relPath, String content) {
        Authority verdict = check(sceneId, relPath);
        if (!verdict.allowed()) {
            repo.appendWriteLog(new WriteLog(null, Instant.now(), sceneId, sessionId,
                    relPath, "denied", null, null));
            return WriteOutcome.refused(verdict.tier(), "⛔ 写入被权限门拒绝[" + verdict.tier() + "档]：" + verdict.reason());
        }
        if (verdict.needApproval()) {
            PermissionRequest req = repo.save(new PermissionRequest(
                    UUID.randomUUID().toString().substring(0, 8), sessionId, sceneId,
                    "write_memory_file",
                    argsJson(relPath, content), relPath, verdict.tier(), verdict.reason(),
                    "pending", null, Instant.now()));
            return WriteOutcome.pending(req.id(), verdict.tier(),
                    "⏸ 写入[" + verdict.tier() + "档]待主人批准：\n" + verdict.reason()
                            + "\n目标：" + relPath + "\n（申请 id：" + req.id()
                            + "；主人批准/拒绝后系统会通知你，在此之前不要重复发起同一写入）");
        }
        int bytes = writer.writeText(relPath, content);
        repo.appendWriteLog(WriteLog.ok(sceneId, sessionId, relPath, bytes, null));
        return WriteOutcome.done("D", "✓ 已写入 " + relPath + "（" + bytes + " 字节，D 档直写，已留写痕）");
    }

    /** 人对申请做决定：批准 → 真写 + 写痕；拒绝 → 状态与写痕。返回给 agent 的续聊提示。 */
    public String decide(String requestId, boolean approved) {
        PermissionRequest req = repo.findById(requestId)
                .orElseThrow(() -> new NoSuchElementException("权限申请不存在: " + requestId));
        if (!"pending".equals(req.status())) {
            throw new IllegalStateException("该申请已处理（" + req.status() + "）");
        }
        String relPath = req.relPath() == null ? "" : req.relPath();
        if (approved) {
            String content = extractContent(req.argsJson());
            int bytes = writer.writeText(relPath, content);
            repo.updateStatus(requestId, "approved");
            repo.appendWriteLog(WriteLog.ok(req.sceneId(), req.sessionId(), relPath, bytes, requestId));
            return "主人已批准写入（" + req.tier() + " 档，申请 " + requestId + "）：文件已写入 "
                    + relPath + "（" + bytes + " 字节）。请继续你的任务。";
        }
        repo.updateStatus(requestId, "denied");
        repo.appendWriteLog(new WriteLog(null, Instant.now(), req.sceneId(), req.sessionId(),
                relPath, "denied", null, requestId));
        return "主人拒绝了这次写入（申请 " + requestId + "，目标 " + relPath
                + "）。不要重试同一写入；请按现有信息完成任务或说明卡点。";
    }

    public List<PermissionRequest> pendingFor(String sessionId) {
        return repo.findPending(sessionId);
    }

    public List<WriteLog> recentWrites(String sceneId, int limit) {
        return repo.recentWriteLogs(sceneId, limit);
    }

    /**
     * 机主的面板直写（勾待办等人的操作）：不走权限门（门是管 AI 的），但留写痕。
     * 路径仍限记忆仓库内（MemoryWriter 物理防线）。
     */
    public WriteOutcome ownerWrite(String relPath, String content) {
        int bytes = writer.writeText(relPath, content);
        repo.appendWriteLog(WriteLog.ok(null, null, relPath, bytes, null));
        return WriteOutcome.done("D", "✓ 已写入 " + relPath + "（" + bytes + " 字节）");
    }

    /** 分档规则表（authority 面板展示用）。 */
    public Map<String, Object> rules() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ruleOwner", RULE_OWNER);
        m.put("ruleFiles", RULE_FILES);
        m.put("boardPaths", BOARD_PATHS);
        m.put("tiers", List.of(
                Map.of("tier", "A", "name", "规则文件", "desc", "只有规则负责人（" + RULE_OWNER + "）可改，且需审批"),
                Map.of("tier", "B", "name", "共享板", "desc", "大家的账本，写入前过一道确认"),
                Map.of("tier", "D", "name", "自己的地盘", "desc", "memory/{场景}/ 下直接写，留写痕"),
                Map.of("tier", "E", "name", "别人的地盘", "desc", "禁写，跨场景协作走派单"),
                Map.of("tier", "C", "name", "工具与运行时", "desc", "记忆仓库之外，物理禁止")));
        return m;
    }

    private static String normalize(String p) {
        if (p == null) return null;
        String s = p.trim();
        while (s.startsWith("./")) s = s.substring(2);
        return s;
    }

    private String argsJson(String relPath, String content) {
        try {
            return mapper.writeValueAsString(mapper.createObjectNode()
                    .put("relPath", relPath).put("content", content));
        } catch (Exception e) {
            return "{}";
        }
    }

    private String extractContent(String argsJson) {
        try {
            JsonNode n = mapper.readTree(argsJson == null ? "{}" : argsJson);
            return n.path("content").asText("");
        } catch (Exception e) {
            return "";
        }
    }
}
