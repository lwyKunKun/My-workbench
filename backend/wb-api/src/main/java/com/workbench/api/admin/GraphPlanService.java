package com.workbench.api.admin;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.GraphPlanSessionEntity;
import com.workbench.infra.m4.GraphPlanSessionJpa;
import com.workbench.infra.m4.KnowledgeGraphEntity;
import com.workbench.infra.m4.KnowledgeGraphJpa;
import com.workbench.infra.m4.KnowledgeNodeJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 图谱规划多轮澄清（移植 personal-work GraphPlanService，模型解析走 ChatClientManager）：
 * 状态机 NEED_INFO（追问 1-3 题/轮，最多 3 轮）→ READY（草案）→ GENERATED（写入知识图谱）。
 */
@Service
public class GraphPlanService {

    public static final int MAX_CLARIFY_ROUNDS = 3;
    private static final int MAX_QUESTIONS_PER_ROUND = 3;
    private static final int MAX_OPTIONS_PER_QUESTION = 4;
    private static final int MAX_SPINES = 8;
    private static final int MAX_BRANCHES_PER_NODE = 4;
    private static final int MAX_BRANCH_DEPTH = 3;
    private static final int MAX_TOTAL_NODES = 40;
    private static final Set<String> STATUSES = Set.of("NEED_INFO", "READY");

    /** ---- 会话历史结构（JSON 持久化） ---- */
    public record ClarifyQuestion(String key, String question, List<String> options, Boolean allowCustom) {
        public boolean customAllowed() { return allowCustom == null || allowCustom; }
    }

    public record GraphPlanAnswer(String questionKey, List<String> selectedOptions, String customText) {}

    public record GraphPlanRound(int round, String reply, List<ClarifyQuestion> questions,
                                 List<GraphPlanAnswer> answers) {}

    public record GraphPlanDecision(String status, String reply, List<ClarifyQuestion> questions,
                                    GraphPlanDraft plan) {}

    public record BranchDraft(String title, String category, String summary, String content,
                              List<String> tags, List<BranchDraft> children) {}

    public record SpineDraft(String title, String badgeText, String summary, String content,
                             List<String> tags, Boolean highlighted, List<BranchDraft> branches) {}

    public record GraphPlanDraft(String title, String description, List<String> assumptions,
                                 List<SpineDraft> spines) {}

    private final GraphPlanSessionJpa sessions;
    private final KnowledgeGraphJpa graphs;
    private final KnowledgeNodeJpa nodes;
    private final AiChatModelResolver chatResolver;
    private final ObjectMapper objectMapper;

    public GraphPlanService(GraphPlanSessionJpa sessions, KnowledgeGraphJpa graphs, KnowledgeNodeJpa nodes,
                            AiChatModelResolver chatResolver, ObjectMapper objectMapper) {
        this.sessions = sessions;
        this.graphs = graphs;
        this.nodes = nodes;
        this.chatResolver = chatResolver;
        this.objectMapper = objectMapper;
    }

    // ---------- 会话 CRUD ----------

    public List<Map<String, Object>> listSessions() {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        List<Map<String, Object>> out = new ArrayList<>();
        for (GraphPlanSessionEntity s : sessions.findTop20ByUserIdOrderByIdDesc(userId)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.id);
            m.put("title", s.title);
            m.put("goal", s.goal);
            m.put("status", s.status);
            m.put("graphId", s.graphId);
            m.put("updateTime", s.updateTime != null ? s.updateTime : s.createTime);
            out.add(m);
        }
        return out;
    }

    public Map<String, Object> getSession(Long id) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        return toVo(requireSession(id, userId));
    }

    /** 创建会话：第一轮评估（信息够就直接 READY） */
    @Transactional
    public Map<String, Object> createSession(String goal) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        if (!StringUtils.hasText(goal) || goal.trim().isEmpty()) throw new ServiceException("请描述你的规划需求");
        String g = goal.trim();
        if (g.length() > 2000) g = g.substring(0, 2000);

        GraphPlanSessionEntity s = new GraphPlanSessionEntity();
        s.userId = userId;
        s.goal = g;
        s.status = GraphPlanSessionEntity.STATUS_NEED_INFO;
        s.clarifyRound = 0;
        s.historyJson = "[]";
        s.createTime = Instant.now();
        try { s.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        s = sessions.save(s);

        applyDecision(s, evaluate(g, List.of(), 0, false));
        s.title = initialTitle(s);
        s.updateTime = Instant.now();
        sessions.save(s);
        return toVo(sessions.findById(s.id).orElse(s));
    }

    /** 提交某轮答案：追加历史 → 下一轮评估（第 3 轮强制 READY） */
    @Transactional
    public Map<String, Object> submitAnswers(Long id, Integer round, List<AnswerItem> answers) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        GraphPlanSessionEntity s = requireSession(id, userId);
        if (!GraphPlanSessionEntity.STATUS_NEED_INFO.equals(s.status)) {
            throw new ServiceException("会话当前不接受回答");
        }
        if (answers == null || answers.isEmpty()) throw new ServiceException("请回答本轮问题");
        if (round == null || round != s.clarifyRound + 1) {
            throw new ServiceException("回答轮次不匹配，请刷新后重试");
        }
        List<GraphPlanRound> rounds = readRounds(s.historyJson);
        // 取上一轮评估提出的问题，与答案配对成完整一轮
        List<ClarifyQuestion> questions = rounds.isEmpty() ? List.of()
                : rounds.get(rounds.size() - 1).questions();
        List<GraphPlanAnswer> cleaned = new ArrayList<>();
        for (AnswerItem a : answers) {
            if (!StringUtils.hasText(a.questionKey())) continue;
            List<String> opts = a.selectedOptions() == null ? List.of()
                    : a.selectedOptions().stream().filter(StringUtils::hasText).limit(MAX_OPTIONS_PER_QUESTION).toList();
            String custom = a.customText() == null ? "" : a.customText().trim();
            if (opts.isEmpty() && custom.isEmpty()) continue;
            cleaned.add(new GraphPlanAnswer(a.questionKey(), opts, clip(custom, 1000)));
        }
        if (cleaned.isEmpty()) throw new ServiceException("回答内容不能全为空");
        rounds.add(new GraphPlanRound(round, "", questions, cleaned));
        s.historyJson = writeJson(rounds);
        s.clarifyRound = round;
        s.updateTime = Instant.now();

        boolean forcedReady = s.clarifyRound >= MAX_CLARIFY_ROUNDS;
        applyDecision(s, evaluate(s.goal, rounds, s.clarifyRound, forcedReady));
        if (GraphPlanSessionEntity.STATUS_READY.equals(s.status)) s.title = initialTitle(s);
        sessions.save(s);
        return toVo(s);
    }

    /** 生成图谱：把 READY 草案写入 pw_knowledge_graph/node */
    @Transactional
    public Map<String, Object> generateGraph(Long id) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        GraphPlanSessionEntity s = requireSession(id, userId);
        if (GraphPlanSessionEntity.STATUS_GENERATED.equals(s.status) && s.graphId != null) {
            return toVo(s);
        }
        if (!GraphPlanSessionEntity.STATUS_READY.equals(s.status)) {
            throw new ServiceException("计划尚未就绪，先完成澄清问答");
        }
        GraphPlanDraft plan = readPlan(s.planJson);
        KnowledgeGraphEntity g = new KnowledgeGraphEntity();
        g.title = clip(plan.title(), 160);
        g.description = clip(plan.description(), 500);
        g.createTime = Instant.now();
        try { g.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        g = graphs.save(g);

        int[] counter = {0};
        int order = 0;
        for (SpineDraft spine : plan.spines()) {
            var main = new com.workbench.infra.m4.KnowledgeNodeEntity();
            main.graphId = g.id;
            main.nodeType = "MAIN";
            main.title = clip(spine.title(), 160);
            main.summary = clip(spine.summary(), 500);
            main.content = clip(spine.content(), 2000);
            main.badgeText = clip(spine.badgeText(), 32);
            main.tags = joinTags(spine.tags());
            main.highlighted = Boolean.TRUE.equals(spine.highlighted) ? "1" : "0";
            main.sortOrder = order;
            main.createTime = Instant.now();
            nodes.save(main);
            counter[0]++;
            createBranches(g.id, main.id, spine.branches(), 1, counter);
            order += 10;
        }
        s.status = GraphPlanSessionEntity.STATUS_GENERATED;
        s.graphId = g.id;
        s.title = clip(plan.title(), 160);
        s.updateTime = Instant.now();
        sessions.save(s);
        return toVo(s);
    }

    private void createBranches(Long graphId, Long parentId, List<BranchDraft> branches,
                                int depth, int[] counter) {
        if (branches == null || branches.isEmpty() || depth > MAX_BRANCH_DEPTH) return;
        int order = 0;
        for (var b : branches) {
            if (counter[0] >= MAX_TOTAL_NODES) return;
            var node = new com.workbench.infra.m4.KnowledgeNodeEntity();
            node.graphId = graphId;
            node.parentId = parentId;
            node.nodeType = "BRANCH";
            node.title = clip(b.title(), 160);
            node.summary = clip(b.summary(), 500);
            node.content = clip(b.content(), 2000);
            node.category = clip(b.category(), 64);
            node.tags = joinTags(b.tags());
            node.sortOrder = order;
            node.createTime = Instant.now();
            nodes.save(node);
            counter[0]++;
            createBranches(graphId, node.id, b.children(), depth + 1, counter);
            order += 10;
        }
    }

    // ---------- 模型评估 ----------

    private GraphPlanDecision evaluate(String goal, List<GraphPlanRound> rounds, int clarifyRound,
                                       boolean forcedReady) {
        var resolved = chatResolver.resolve(AiFeature.GRAPH_PLAN);
        String system = systemPrompt(forcedReady);
        String user = userPrompt(goal, rounds, clarifyRound, forcedReady);
        ServiceException last = new ServiceException("AI 输出无法解析");
        for (int attempt = 1; attempt <= 2; attempt++) {
            String prompt = attempt == 1 ? user
                    : user + "\n\n【上次输出存在问题】\n" + last.getMessage() + "\n请修正后重新输出。只输出严格合法的 JSON 对象。";
            try {
                String out = resolved.client().prompt()
                        .system(system)
                        .user(prompt)
                        .options(OpenAiChatOptions.builder().model(resolved.modelKey()).temperature(1.0))
                        .call()
                        .content();
                return normalizeDecision(parseDecision(out), forcedReady);
            } catch (ServiceException e) {
                last = e;
            } catch (Exception e) {
                last = new ServiceException("AI 调用失败：" + e.getMessage());
            }
        }
        throw last;
    }

    private void applyDecision(GraphPlanSessionEntity s, GraphPlanDecision d) {
        if ("NEED_INFO".equals(d.status())) {
            s.status = GraphPlanSessionEntity.STATUS_NEED_INFO;
            s.planJson = null;
            if (s.title == null || s.title.isBlank()) s.title = clip(s.goal, 60);
        } else {
            s.status = GraphPlanSessionEntity.STATUS_READY;
            s.planJson = writeJson(d.plan());
        }
        // 把本轮评估（reply + questions）追加进历史（作为「无答案轮」，答案在下一轮提交时配对）
        List<GraphPlanRound> rounds = readRounds(s.historyJson);
        List<GraphPlanRound> merged = new ArrayList<>(rounds);
        boolean answersEmpty = rounds.isEmpty() || rounds.get(rounds.size() - 1).answers().isEmpty();
        if (!answersEmpty) {
            merged.add(new GraphPlanRound(merged.size() + 1, clip(d.reply(), 500),
                    d.questions() == null ? List.of() : d.questions(), List.of()));
        } else if (!merged.isEmpty()) {
            // 覆盖最后一轮的 reply/questions（同一轮：先问题后答案）
            var lastR = merged.remove(merged.size() - 1);
            if (lastR.answers().isEmpty()) {
                merged.add(new GraphPlanRound(lastR.round(), clip(d.reply(), 500),
                        d.questions() == null ? List.of() : d.questions(), lastR.answers()));
            } else {
                merged.add(lastR);
            }
        } else {
            merged.add(new GraphPlanRound(1, clip(d.reply(), 500),
                    d.questions() == null ? List.of() : d.questions(), List.of()));
        }
        s.historyJson = writeJson(merged);
    }

    // ---------- 提示词（对齐 personal-work GraphPlanPrompts，精简） ----------

    private String systemPrompt(boolean forcedReady) {
        return """
                你是一个严谨、务实的「知识图谱规划助手」，负责把用户模糊的学习/知识需求规划为一张可执行的主轴知识图谱。
                每次回复必须二选一：
                - NEED_INFO：信息不足时，只提出 1-3 个最关键的互不重复问题（不重复历史已答内容），每题给 2-4 个推荐选项并允许自定义；
                - READY：信息足够时，输出完整规划草案：plan={title, description, assumptions, spines:[{title, badgeText, summary, content, tags, highlighted, branches:[{title, category, summary, content, tags, children:[...]}]}]}。
                规划要求：spines 为 3-8 个递进主轴阶段；每阶段 2-4 个分支，分支层级最多 3 层，总节点不超过 40；每节点含 title/summary(一句话)/content(Markdown 60-200 字)/tags(0-4 个)；标题具体可执行，避免空泛口号。
                forcedReady=true 时绝对禁止 NEED_INFO，必须基于已有回答与合理默认假设输出 READY，并把默认假设写入 plan.assumptions。
                全部使用简体中文；只输出一个合法 JSON 对象：{status, reply, questions?, plan?}，questions 与 plan 二选一非空，不要 Markdown 围栏或多余文字。
                """ + (forcedReady ? "【本轮强制收敛】必须输出 READY。" : "【本轮判断】信息不足可 NEED_INFO，足够则 READY。");
    }

    private String userPrompt(String goal, List<GraphPlanRound> rounds, int clarifyRound, boolean forcedReady) {
        StringBuilder sb = new StringBuilder();
        sb.append("【用户原始需求】\n").append(clip(goal, 2000)).append("\n\n【已完成问答】\n");
        if (rounds.isEmpty()) sb.append("暂无，这是用户的首次需求描述。\n");
        for (var r : rounds) {
            sb.append("第 ").append(r.round()).append(" 轮\n");
            if (StringUtils.hasText(r.reply())) sb.append("助手说明:").append(r.reply()).append('\n');
            for (var q : r.questions()) {
                sb.append("- [").append(q.key()).append("] ").append(q.question()).append('\n');
                if (q.options() != null && !q.options().isEmpty()) {
                    sb.append("  推荐选项:").append(String.join(" / ", q.options())).append('\n');
                }
            }
            for (var a : r.answers()) {
                String sel = a.selectedOptions() == null ? "" : String.join("、", a.selectedOptions());
                String custom = a.customText() == null ? "" : a.customText();
                sb.append("用户回答:[").append(a.questionKey()).append("] ");
                sb.append(!sel.isEmpty() && !custom.isEmpty() ? sel + "；补充:" + custom
                        : !sel.isEmpty() ? sel : custom).append('\n');
            }
        }
        sb.append("\n【当前状态】已提出追问轮数:").append(clarifyRound).append(" / ").append(MAX_CLARIFY_ROUNDS)
                .append("；本轮 forcedReady=").append(forcedReady).append('\n');
        return sb.toString();
    }

    // ---------- 解析与规范化 ----------

    private record NormalQuestion(String key, String question, List<String> options, Boolean allowCustom) {}

    private GraphPlanDecision parseDecision(String out) {
        if (!StringUtils.hasText(out)) throw new ServiceException("AI 返回为空");
        String t = out.strip();
        int start = t.indexOf('{');
        int end = t.lastIndexOf('}');
        if (start < 0 || end <= start) throw new ServiceException("AI 输出不是 JSON");
        try {
            JsonNode root = objectMapper.readTree(t.substring(start, end + 1));
            String status = root.path("status").asText("");
            String reply = root.path("reply").asText("");
            List<ClarifyQuestion> questions = new ArrayList<>();
            if (root.has("questions") && root.get("questions").isArray()) {
                for (var q : root.get("questions")) {
                    List<String> opts = new ArrayList<>();
                    if (q.has("options") && q.get("options").isArray()) {
                        for (var o : q.get("options")) opts.add(o.asText());
                    }
                    questions.add(new ClarifyQuestion(
                            q.path("key").asText("q" + (questions.size() + 1)),
                            q.path("question").asText(""), opts, q.path("allowCustom").asBoolean(true)));
                }
            }
            GraphPlanDraft plan = null;
            if (root.has("plan") && root.get("plan").isObject()) {
                JsonNode pn = root.get("plan");
                List<SpineDraft> spines = new ArrayList<>();
                if (pn.has("spines") && pn.get("spines").isArray()) {
                    for (var sp : pn.get("spines")) spines.add(readSpine(sp));
                }
                List<String> assumptions = new ArrayList<>();
                if (pn.has("assumptions") && pn.get("assumptions").isArray()) {
                    for (var a : pn.get("assumptions")) assumptions.add(a.asText());
                }
                plan = new GraphPlanDraft(pn.path("title").asText(""), pn.path("description").asText(""),
                        assumptions, spines);
            }
            return new GraphPlanDecision(status, reply, questions, plan);
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("AI 输出解析失败：" + e.getMessage());
        }
    }

    private SpineDraft readSpine(JsonNode n) {
        return new SpineDraft(n.path("title").asText(""), n.path("badgeText").asText(""),
                n.path("summary").asText(""), n.path("content").asText(""),
                readTags(n), n.path("highlighted").asBoolean(false), readBranches(n.get("branches")));
    }

    private List<BranchDraft> readBranches(JsonNode arr) {
        List<BranchDraft> out = new ArrayList<>();
        if (arr != null && arr.isArray()) {
            for (var b : arr) {
                out.add(new BranchDraft(b.path("title").asText(""), b.path("category").asText(""),
                        b.path("summary").asText(""), b.path("content").asText(""),
                        readTags(b), readBranches(b.get("children"))));
            }
        }
        return out;
    }

    private List<String> readTags(JsonNode n) {
        List<String> out = new ArrayList<>();
        if (n.has("tags") && n.get("tags").isArray()) {
            for (var t : n.get("tags")) {
                String v = t.asText().trim();
                if (!v.isEmpty()) out.add(v);
                if (out.size() >= 4) break;
            }
        }
        return out;
    }

    private GraphPlanDecision normalizeDecision(GraphPlanDecision raw, boolean forcedReady) {
        if (raw == null) throw new ServiceException("模型未返回规划结果");
        String status = raw.status() == null ? "" : raw.status().trim().toUpperCase();
        if (!STATUSES.contains(status)) throw new ServiceException("模型返回的规划状态不合法: " + raw.status());
        if (forcedReady && !"READY".equals(status)) {
            throw new ServiceException("已达到最大追问轮数，模型必须输出 READY");
        }
        if ("NEED_INFO".equals(status)) {
            List<ClarifyQuestion> questions = new ArrayList<>();
            if (raw.questions() != null) {
                for (var q : raw.questions()) {
                    if (questions.size() >= MAX_QUESTIONS_PER_ROUND) break;
                    if (!StringUtils.hasText(q.question())) continue;
                    List<String> opts = q.options() == null ? List.of()
                            : q.options().stream().filter(StringUtils::hasText)
                            .limit(MAX_OPTIONS_PER_QUESTION).toList();
                    questions.add(new ClarifyQuestion(
                            StringUtils.hasText(q.key()) ? q.key() : "q" + (questions.size() + 1),
                            clip(q.question(), 200), opts, q.customAllowed()));
                }
            }
            if (questions.isEmpty()) throw new ServiceException("NEED_INFO 缺少关键问题");
            String reply = StringUtils.hasText(raw.reply()) ? clip(raw.reply(), 500) : "请补充以下信息，以便生成更合适的规划。";
            return new GraphPlanDecision("NEED_INFO", reply, questions, null);
        }
        GraphPlanDraft plan = raw.plan();
        if (plan == null || !StringUtils.hasText(plan.title()) || plan.spines() == null || plan.spines().isEmpty()) {
            throw new ServiceException("READY 缺少完整规划草案");
        }
        List<SpineDraft> spines = plan.spines().stream().limit(MAX_SPINES).toList();
        String reply = StringUtils.hasText(raw.reply()) ? clip(raw.reply(), 500) : "规划草案已就绪，可生成知识图谱。";
        return new GraphPlanDecision("READY", reply,
                raw.questions() == null ? List.of() : raw.questions(), plan);
    }

    // ---------- 工具 ----------

    public record AnswerItem(String questionKey, List<String> selectedOptions, String customText) {}

    public record AnswerRequest(Integer round, List<AnswerItem> answers) {}

    private GraphPlanSessionEntity requireSession(Long id, Long userId) {
        var s = sessions.findById(id).orElseThrow(() -> new ServiceException("会话不存在"));
        if (!s.userId.equals(userId)) throw new ServiceException("无权访问该会话");
        return s;
    }

    @SuppressWarnings("unchecked")
    private List<GraphPlanRound> readRounds(String json) {
        try {
            return objectMapper.readValue(json == null || json.isBlank() ? "[]" : json,
                    objectMapper.getTypeFactory().constructCollectionType(List.class, GraphPlanRound.class));
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    private GraphPlanDraft readPlan(String json) {
        try {
            return objectMapper.readValue(json, GraphPlanDraft.class);
        } catch (Exception e) {
            throw new ServiceException("草案数据损坏，请重新规划");
        }
    }

    private String writeJson(Object o) {
        try {
            return objectMapper.writeValueAsString(o);
        } catch (Exception e) {
            throw new ServiceException("会话数据序列化失败");
        }
    }

    private String initialTitle(GraphPlanSessionEntity s) {
        if (GraphPlanSessionEntity.STATUS_READY.equals(s.status) && StringUtils.hasText(s.planJson)) {
            try {
                return clip(readPlan(s.planJson).title(), 160);
            } catch (Exception ignored) {}
        }
        return clip(s.goal, 60);
    }

    private String joinTags(List<String> tags) {
        if (tags == null || tags.isEmpty()) return "";
        return String.join(",", tags.stream().limit(12).toList());
    }

    private static String clip(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }

    private Map<String, Object> toVo(GraphPlanSessionEntity s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.id);
        m.put("title", s.title);
        m.put("goal", s.goal);
        m.put("status", s.status);
        m.put("clarifyRound", s.clarifyRound);
        m.put("maxRounds", MAX_CLARIFY_ROUNDS);
        m.put("rounds", readRounds(s.historyJson));
        m.put("plan", GraphPlanSessionEntity.STATUS_NEED_INFO.equals(s.status) ? null : safePlan(s.planJson));
        m.put("graphId", s.graphId);
        m.put("createTime", s.createTime);
        m.put("updateTime", s.updateTime);
        return m;
    }

    private Object safePlan(String json) {
        if (!StringUtils.hasText(json)) return null;
        try {
            return objectMapper.readValue(json, Object.class);
        } catch (Exception e) {
            return null;
        }
    }
}
