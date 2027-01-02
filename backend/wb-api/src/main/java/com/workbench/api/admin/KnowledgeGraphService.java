package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.admin.AiUsageService;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import com.workbench.infra.m4.FlashNoteJpa;
import com.workbench.infra.m4.KnowledgeGraphEntity;
import com.workbench.infra.m4.KnowledgeGraphJpa;
import com.workbench.infra.m4.KnowledgeNodeEntity;
import com.workbench.infra.m4.KnowledgeNodeJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 知识图谱：MAIN 根节点 + BRANCH 邻接树（移植 personal-work /graphs）。
 * graph_plan 一期为单轮 AI 生成草案（朋友的多轮澄清会话后续升级）。
 * 节点可弱关联个人 Wiki 路径（wiki_path），不与笔记 LINK 模式合并。
 */
@Service
public class KnowledgeGraphService {

    private final KnowledgeGraphJpa graphs;
    private final KnowledgeNodeJpa nodes;
    private final FlashNoteJpa flashNotes;
    private final AiChatModelResolver chatResolver;
    private final AiUsageService usageService;
    private final WikiRootService wikiRoots;

    public KnowledgeGraphService(KnowledgeGraphJpa graphs, KnowledgeNodeJpa nodes,
                                 FlashNoteJpa flashNotes, AiChatModelResolver chatResolver,
                                 AiUsageService usageService, WikiRootService wikiRoots) {
        this.graphs = graphs;
        this.nodes = nodes;
        this.flashNotes = flashNotes;
        this.chatResolver = chatResolver;
        this.usageService = usageService;
        this.wikiRoots = wikiRoots;
    }

    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (KnowledgeGraphEntity g : graphs.findAllByOrderByIdDesc()) {
            List<KnowledgeNodeEntity> ns = nodes.findByGraphIdOrderBySortOrderAscIdAsc(g.id);
            Map<String, Object> m = graphSummaryMap(g, ns.size(), countMain(ns));
            out.add(m);
        }
        return out;
    }

    /** 图详情 + 全部节点（同时提供顶层 id/title 与 graph 汇总对象，兼容两套前端） */
    public Map<String, Object> detail(Long graphId) {
        KnowledgeGraphEntity g = requireGraph(graphId);
        List<KnowledgeNodeEntity> ns = nodes.findByGraphIdOrderBySortOrderAscIdAsc(graphId);
        Map<String, Object> summary = graphSummaryMap(g, ns.size(), countMain(ns));
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("id", g.id);
        out.put("title", g.title);
        out.put("description", g.description);
        out.put("graph", summary);
        out.put("nodeCount", ns.size());
        out.put("mainCount", countMain(ns));
        out.put("createTime", g.createTime);
        out.put("updateTime", g.updateTime);
        out.put("nodes", nodeVos(ns));
        return out;
    }

    private Map<String, Object> graphSummaryMap(KnowledgeGraphEntity g, int nodeCount, int mainCount) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("id", g.id);
        m.put("title", g.title);
        m.put("description", g.description == null ? "" : g.description);
        m.put("remark", g.remark);
        m.put("nodeCount", nodeCount);
        m.put("mainCount", mainCount);
        m.put("createTime", g.createTime);
        m.put("updateTime", g.updateTime);
        return m;
    }

    private int countMain(List<KnowledgeNodeEntity> ns) {
        int c = 0;
        for (KnowledgeNodeEntity n : ns) {
            if ("MAIN".equals(n.nodeType) && n.parentId == null) c++;
        }
        return c;
    }

    /** 节点 VO：保留 tags/highlighted 原始字符串格式，补充关联笔记模式与失效提示字段 */
    private List<Map<String, Object>> nodeVos(List<KnowledgeNodeEntity> list) {
        java.util.Set<Long> refIds = new java.util.HashSet<>();
        for (KnowledgeNodeEntity n : list) {
            if (n.linkedNoteId != null) refIds.add(n.linkedNoteId);
        }
        Map<Long, FlashNoteEntity> refMap = new java.util.HashMap<>();
        if (!refIds.isEmpty()) {
            for (FlashNoteEntity fn : flashNotes.findByIdIn(new ArrayList<>(refIds))) {
                refMap.put(fn.id, fn);
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (KnowledgeNodeEntity n : list) {
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", n.id);
            m.put("graphId", n.graphId);
            m.put("parentId", n.parentId);
            m.put("nodeType", n.nodeType);
            m.put("badgeText", n.badgeText);
            m.put("category", n.category);
            m.put("title", n.title);
            m.put("summary", n.summary);
            m.put("content", n.content);
            m.put("tags", n.tags == null ? "" : n.tags);
            m.put("sortOrder", n.sortOrder);
            m.put("highlighted", n.highlighted == null ? "0" : n.highlighted);
            m.put("noteMode", StringUtils.hasText(n.noteMode) ? n.noteMode : "INLINE");
            m.put("linkedNoteId", n.linkedNoteId);
            m.put("wikiPath", StringUtils.hasText(n.wikiPath) ? n.wikiPath : null);
            m.put("wikiRootCode", StringUtils.hasText(n.wikiRootCode) ? n.wikiRootCode : null);
            m.put("wikiPathExists", StringUtils.hasText(n.wikiPath) && wikiFileExists(n.wikiRootCode, n.wikiPath));
            m.put("remark", n.remark);
            m.put("createTime", n.createTime);
            m.put("updateTime", n.updateTime);
            FlashNoteEntity ref = n.linkedNoteId == null ? null : refMap.get(n.linkedNoteId);
            m.put("linkedNoteExists", ref != null);
            if (ref != null) {
                m.put("linkedNoteTitle", StringUtils.hasText(ref.title)
                        ? ref.title
                        : (ref.content == null ? "" : ref.content.substring(0, Math.min(40, ref.content.length()))));
            } else {
                m.put("linkedNoteTitle", null);
            }
            out.add(m);
        }
        return out;
    }

    /** 相对 Wiki 根路径是否存在（越界/未配置均视为不存在） */
    private boolean wikiFileExists(String rootCode, String relative) {
        if (!StringUtils.hasText(relative)) return false;
        try {
            var ent = wikiRoots.require(rootCode);
            Path root = wikiRoots.resolvePath(ent.rootPath);
            if (!Files.isDirectory(root)) return false;
            String rel = relative.trim().replace('\\', '/');
            while (rel.startsWith("/")) rel = rel.substring(1);
            Path file = root.resolve(rel).normalize();
            return file.startsWith(root) && Files.isRegularFile(file);
        } catch (Exception e) {
            return false;
        }
    }

    @Transactional
    public KnowledgeGraphEntity add(KnowledgeGraphEntity g) {
        if (!StringUtils.hasText(g.title)) throw new ServiceException("标题必填");
        g.title = g.title.trim();
        g.createTime = Instant.now();
        try { g.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        return graphs.save(g);
    }

    @Transactional
    public void update(Long graphId, Map<String, Object> body) {
        KnowledgeGraphEntity db = requireGraph(graphId);
        if (body.containsKey("title") && body.get("title") != null && StringUtils.hasText(String.valueOf(body.get("title")))) {
            db.title = String.valueOf(body.get("title")).trim();
        }
        if (body.containsKey("description")) db.description = body.get("description") == null ? "" : String.valueOf(body.get("description"));
        if (body.containsKey("remark")) db.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        graphs.save(db);
    }

    @Transactional
    public void delete(Long graphId) {
        nodes.deleteByGraphId(graphId);
        graphs.deleteById(graphId);
    }

    public KnowledgeNodeEntity requireNode(Long nodeId) {
        return nodes.findById(nodeId).orElseThrow(() -> new ServiceException("节点不存在"));
    }

    @Transactional
    public Map<String, Object> addNode(Long graphId, Map<String, Object> body) {
        requireGraph(graphId);
        if (body == null || body.get("title") == null || !StringUtils.hasText(String.valueOf(body.get("title")))) {
            throw new ServiceException("节点标题必填");
        }
        KnowledgeNodeEntity n = new KnowledgeNodeEntity();
        n.graphId = graphId;
        n.title = String.valueOf(body.get("title")).trim();
        n.nodeType = body.get("nodeType") == null || !StringUtils.hasText(String.valueOf(body.get("nodeType")))
                ? "BRANCH" : String.valueOf(body.get("nodeType"));
        applyNodeFields(n, body, true);
        // 新增节点同样接收 parentId（与 updateNode 校验一致），否则"添加子分支"会静默丢失父节点导致画布上不可见
        if (body.containsKey("parentId") && body.get("parentId") != null) {
            Long pid = toLong(body.get("parentId"));
            if (pid != null) {
                KnowledgeNodeEntity p = nodes.findById(pid).orElseThrow(() -> new ServiceException("父节点不存在"));
                if (!graphId.equals(p.graphId)) throw new ServiceException("父节点不属于该图谱");
            }
            n.parentId = pid;
        }
        n.createTime = Instant.now();
        try { n.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        return nodeVos(List.of(nodes.save(n))).get(0);
    }

    @Transactional
    public Map<String, Object> updateNode(Long graphId, Long nodeId, Map<String, Object> body) {
        KnowledgeNodeEntity db = nodes.findById(nodeId).orElseThrow(() -> new ServiceException("节点不存在"));
        if (!db.graphId.equals(graphId)) throw new ServiceException("节点不属于该图谱");
        applyNodeFields(db, body == null ? Map.of() : body, false);
        if (body != null && body.containsKey("parentId")) {
            Long pid = toLong(body.get("parentId"));
            if (pid != null) {
                if (pid.equals(nodeId)) throw new ServiceException("父节点不能是自己");
                KnowledgeNodeEntity p = nodes.findById(pid).orElseThrow(() -> new ServiceException("父节点不存在"));
                if (!graphId.equals(p.graphId)) throw new ServiceException("父节点不属于该图谱");
            }
            db.parentId = pid;
        }
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        return nodeVos(List.of(nodes.save(db))).get(0);
    }

    private void applyNodeFields(KnowledgeNodeEntity db, Map<String, Object> body, boolean creating) {
        if (!creating && body.containsKey("title")) {
            Object tv = body.get("title");
            if (tv == null || !StringUtils.hasText(String.valueOf(tv))) throw new ServiceException("节点标题不能为空");
            db.title = String.valueOf(tv).trim();
        }
        if (body.containsKey("summary")) db.summary = body.get("summary") == null ? "" : String.valueOf(body.get("summary"));
        if (body.containsKey("content")) db.content = body.get("content") == null ? null : String.valueOf(body.get("content"));
        if (body.containsKey("category")) db.category = body.get("category") == null ? "" : String.valueOf(body.get("category"));
        if (body.containsKey("badgeText")) db.badgeText = body.get("badgeText") == null ? "" : String.valueOf(body.get("badgeText"));
        if (body.containsKey("tags")) db.tags = normalizeTags(body.get("tags"));
        else if (creating) db.tags = "";
        if (body.containsKey("sortOrder") && body.get("sortOrder") != null) {
            db.sortOrder = Integer.valueOf(String.valueOf(body.get("sortOrder")));
        } else if (db.sortOrder == null) {
            db.sortOrder = 0;
        }
        if (body.containsKey("highlighted")) db.highlighted = normalizeFlag(body.get("highlighted"));
        else if (creating || db.highlighted == null) db.highlighted = "0";

        if (body.containsKey("noteMode") && body.get("noteMode") != null) {
            String mode = String.valueOf(body.get("noteMode"));
            if (!"INLINE".equals(mode) && !"LINK".equals(mode)) throw new ServiceException("内容模式只能是 INLINE 或 LINK");
            db.noteMode = mode;
        } else if (!StringUtils.hasText(db.noteMode)) {
            db.noteMode = "INLINE";
        }
        if ("LINK".equals(db.noteMode)) {
            if (body.containsKey("linkedNoteId")) db.linkedNoteId = toLong(body.get("linkedNoteId"));
            if (db.linkedNoteId == null) throw new ServiceException("关联笔记模式请选择要关联的笔记");
            if (!flashNotes.existsById(db.linkedNoteId)) throw new ServiceException("关联的笔记不存在或已被删除");
        } else {
            db.linkedNoteId = null;
        }

        // 弱关联 Wiki：与笔记模式正交；空串/null 清除
        if (body.containsKey("wikiPath")) {
            Object wp = body.get("wikiPath");
            if (wp == null || !StringUtils.hasText(String.valueOf(wp))) {
                db.wikiPath = null;
            } else {
                String rel = String.valueOf(wp).trim().replace('\\', '/');
                while (rel.startsWith("/")) rel = rel.substring(1);
                if (rel.contains("..")) throw new ServiceException("Wiki 路径不能包含 ..");
                if (rel.length() > 500) throw new ServiceException("Wiki 路径过长");
                db.wikiPath = rel;
            }
        }
        if (body.containsKey("wikiRootCode")) {
            Object rc = body.get("wikiRootCode");
            if (rc == null || !StringUtils.hasText(String.valueOf(rc))) {
                db.wikiRootCode = null;
            } else {
                String code = String.valueOf(rc).trim();
                wikiRoots.require(code); // 校验存在
                db.wikiRootCode = code;
            }
        }
    }

    private String normalizeTags(Object raw) {
        if (raw == null) return "";
        if (raw instanceof List<?> list) {
            List<String> parts = new ArrayList<>();
            for (Object o : list) {
                if (o != null && StringUtils.hasText(String.valueOf(o))) parts.add(String.valueOf(o).trim());
            }
            return String.join(",", parts);
        }
        return String.valueOf(raw).trim();
    }

    private String normalizeFlag(Object raw) {
        if (raw instanceof Boolean b) return b ? "1" : "0";
        String s = raw == null ? "" : String.valueOf(raw).trim();
        return ("1".equals(s) || "true".equalsIgnoreCase(s)) ? "1" : "0";
    }

    private Long toLong(Object o) {
        if (o == null || String.valueOf(o).isBlank()) return null;
        return Long.valueOf(String.valueOf(o));
    }

    /** 删除节点：子节点上提一级（parent 改为被删节点的 parent），保持树不断 */
    @Transactional
    public void deleteNode(Long graphId, Long nodeId) {
        KnowledgeNodeEntity db = nodes.findById(nodeId).orElseThrow(() -> new ServiceException("节点不存在"));
        if (!db.graphId.equals(graphId)) throw new ServiceException("节点不属于该图谱");
        for (KnowledgeNodeEntity child : nodes.findByParentId(nodeId)) {
            child.parentId = db.parentId;
            if (child.nodeType.equals("MAIN")) child.nodeType = "BRANCH";
            child.updateTime = Instant.now();
            nodes.save(child);
        }
        nodes.delete(db);
    }

    /** AI 单轮生成草案（graph_plan）：清空现有节点后写入 MAIN + BRANCH 树 */
    @Transactional
    public KnowledgeGraphEntity generatePlan(Long graphId, String topic, String requirement) {
        KnowledgeGraphEntity g = requireGraph(graphId);
        var resolved = chatResolver.resolve(AiFeature.GRAPH_PLAN);
        try {
            String prompt = "你是知识图谱规划助手。请为主题「" + g.title + "」"
                    + (StringUtils.hasText(topic) ? "（聚焦：" + topic + "）" : "")
                    + (StringUtils.hasText(requirement) ? "，用户要求：" + requirement + "。" : "。")
                    + """
                    生成主轴树状学习图谱。严格按以下 JSON 格式输出，不要输出任何其他文字：
                    {"nodes":[{"type":"MAIN","title":"根节点标题","summary":"一句话说明","children":[
                      {"title":"分支标题","summary":"说明","badge":"阶段1","children":[...]}]}]}
                    MAIN 只有一个；BRANCH 最多两层，总数 5~12 个。""";
            long start = System.currentTimeMillis();
            var response = resolved.client().prompt()
                    .user(prompt)
                    .options(resolved.optionsBuilder())
                    .call()
                    .chatResponse();
            usageService.recordChat("graph_plan", resolved.modelId(), resolved.modelName(), response, start);
            String out = response == null || response.getResult() == null || response.getResult().getOutput() == null
                    ? null : response.getResult().getOutput().getText();
            if (!StringUtils.hasText(out)) throw new ServiceException("AI 返回为空");
            applyGeneratedPlan(graphId, extractJson(out));
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("AI 生成失败：" + e.getMessage());
        }
        return graphs.findById(graphId).orElseThrow();
    }

    /** 解析 AI 输出 JSON 并写入节点树（覆盖现有节点） */
    @SuppressWarnings("unchecked")
    private void applyGeneratedPlan(Long graphId, String json) {
        com.fasterxml.jackson.databind.JsonNode root =
                parseJson(json);
        nodes.deleteByGraphId(graphId);
        Instant now = Instant.now();
        String by;
        try { by = SecurityUtils.getLoginUser().getUsername(); } catch (Exception e) { by = ""; }

        com.fasterxml.jackson.databind.JsonNode nodesArr = root.get("nodes");
        if (nodesArr == null || !nodesArr.isArray() || nodesArr.isEmpty()) {
            throw new ServiceException("AI 未返回节点");
        }
        var main = nodesArr.get(0);
        KnowledgeNodeEntity mainNode = new KnowledgeNodeEntity();
        mainNode.graphId = graphId;
        mainNode.nodeType = "MAIN";
        mainNode.title = main.path("title").asText("主轴");
        mainNode.summary = main.path("summary").asText("");
        mainNode.createTime = now;
        mainNode.createBy = by;
        nodes.save(mainNode);
        int sort = 0;
        for (var child : main.path("children")) {
            saveBranch(graphId, mainNode.id, child, sort++, now, by, 0);
        }
    }

    private void saveBranch(Long graphId, Long parentId, com.fasterxml.jackson.databind.JsonNode n,
                            int sort, Instant now, String by, int depth) {
        KnowledgeNodeEntity node = new KnowledgeNodeEntity();
        node.graphId = graphId;
        node.parentId = parentId;
        node.nodeType = "BRANCH";
        node.title = n.path("title").asText("分支");
        node.summary = n.path("summary").asText("");
        node.badgeText = n.path("badge").asText("");
        node.sortOrder = sort;
        node.createTime = now;
        node.createBy = by;
        nodes.save(node);
        if (depth < 2) {
            int s = 0;
            for (var sub : n.path("children")) {
                saveBranch(graphId, node.id, sub, s++, now, by, depth + 1);
            }
        }
    }

    private com.fasterxml.jackson.databind.JsonNode parseJson(String text) {
        // 剥掉可能的 ```json 包裹
        String t = text.strip();
        if (t.startsWith("```")) {
            t = t.replaceFirst("^```(json)?", "").replaceFirst("```$", "").strip();
        }
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readTree(t);
        } catch (Exception e) {
            throw new ServiceException("AI 输出不是合法 JSON");
        }
    }

    private static String extractJson(String out) {
        String t = out.strip();
        int start = t.indexOf('{');
        int end = t.lastIndexOf('}');
        if (start >= 0 && end > start) return t.substring(start, end + 1);
        return t;
    }

    private KnowledgeGraphEntity requireGraph(Long id) {
        return graphs.findById(id).orElseThrow(() -> new ServiceException("图谱不存在"));
    }
}
