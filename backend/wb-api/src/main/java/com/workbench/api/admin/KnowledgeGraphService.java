package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.KnowledgeGraphEntity;
import com.workbench.infra.m4.KnowledgeGraphJpa;
import com.workbench.infra.m4.KnowledgeNodeEntity;
import com.workbench.infra.m4.KnowledgeNodeJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 知识图谱：MAIN 根节点 + BRANCH 邻接树（移植 personal-work /graphs）。
 * graph_plan 一期为单轮 AI 生成草案（朋友的多轮澄清会话后续升级）。
 */
@Service
public class KnowledgeGraphService {

    private final KnowledgeGraphJpa graphs;
    private final KnowledgeNodeJpa nodes;
    private final AiChatModelResolver chatResolver;

    public KnowledgeGraphService(KnowledgeGraphJpa graphs, KnowledgeNodeJpa nodes,
                                 AiChatModelResolver chatResolver) {
        this.graphs = graphs;
        this.nodes = nodes;
        this.chatResolver = chatResolver;
    }

    public List<KnowledgeGraphEntity> list() {
        return graphs.findAllByOrderByIdDesc();
    }

    /** 图详情 + 全部节点 */
    public Map<String, Object> detail(Long graphId) {
        KnowledgeGraphEntity g = requireGraph(graphId);
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("id", g.id);
        out.put("title", g.title);
        out.put("description", g.description);
        out.put("nodes", nodes.findByGraphIdOrderBySortOrderAscIdAsc(graphId));
        return out;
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
    public void update(Long graphId, KnowledgeGraphEntity g) {
        KnowledgeGraphEntity db = requireGraph(graphId);
        if (StringUtils.hasText(g.title)) db.title = g.title.trim();
        db.description = g.description == null ? "" : g.description;
        db.remark = g.remark;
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
    public KnowledgeNodeEntity addNode(Long graphId, KnowledgeNodeEntity n) {
        requireGraph(graphId);
        if (!StringUtils.hasText(n.title)) throw new ServiceException("节点标题必填");
        n.graphId = graphId;
        if (n.nodeType == null || !StringUtils.hasText(n.nodeType)) n.nodeType = "BRANCH";
        if (n.sortOrder == null) n.sortOrder = 0;
        if (n.createTime == null) n.createTime = Instant.now();
        try { n.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        return nodes.save(n);
    }

    @Transactional
    public KnowledgeNodeEntity updateNode(Long graphId, Long nodeId, KnowledgeNodeEntity n) {
        KnowledgeNodeEntity db = nodes.findById(nodeId).orElseThrow(() -> new ServiceException("节点不存在"));
        if (!db.graphId.equals(graphId)) throw new ServiceException("节点不属于该图谱");
        if (StringUtils.hasText(n.title)) db.title = n.title.trim();
        db.summary = n.summary == null ? "" : n.summary;
        db.content = n.content;
        db.category = n.category == null ? "" : n.category;
        db.badgeText = n.badgeText == null ? "" : n.badgeText;
        db.tags = n.tags == null ? "" : n.tags;
        if (n.parentId != null) {
            if (n.parentId.equals(nodeId)) throw new ServiceException("父节点不能是自己");
            db.parentId = n.parentId;
        }
        if (n.sortOrder != null) db.sortOrder = n.sortOrder;
        if (StringUtils.hasText(n.highlighted)) db.highlighted = n.highlighted;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        return nodes.save(db);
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
            String out = resolved.client().prompt()
                    .user(prompt)
                    .options(org.springframework.ai.openai.OpenAiChatOptions.builder()
                            .model(resolved.modelKey())
                            .temperature(1.0))
                    .call()
                    .content();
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
