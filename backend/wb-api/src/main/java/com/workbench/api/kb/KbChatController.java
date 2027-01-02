package com.workbench.api.kb;

import com.workbench.api.admin.WikiRootService;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.common.exception.ServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.document.Document;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 知识问答（SSE，对齐 personal-work /kb/chat 约定）：
 * 事件 citations → delta* → done / error；检索失败与模型异常以 error 事件下发。
 */
@RestController
public class KbChatController {

    private static final Logger log = LoggerFactory.getLogger(KbChatController.class);

    private final KbVectorService vectors;
    private final com.workbench.infra.kb.KbSpaceJpa spaces;
    private final WikiRootService wikiRoots;
    private final AiChatModelResolver chatResolver;
    private final WebSearchTool webSearchTool;
    private final KbSkillLoaderTool skillLoaderTool;
    private final KbSkillRegistry skillRegistry;
    private final KbWikiTool wikiTool;
    private final com.workbench.infra.m4.TaskJpa tasks;
    private final com.workbench.api.admin.AiUsageService usageService;
    private final RagProperties ragProperties;

    public KbChatController(KbVectorService vectors, com.workbench.infra.kb.KbSpaceJpa spaces, WikiRootService wikiRoots,
                            AiChatModelResolver chatResolver,
                            WebSearchTool webSearchTool, KbSkillLoaderTool skillLoaderTool,
                            KbSkillRegistry skillRegistry, KbWikiTool wikiTool,
                            com.workbench.infra.m4.TaskJpa tasks,
                            com.workbench.api.admin.AiUsageService usageService,
                            RagProperties ragProperties) {
        this.vectors = vectors;
        this.spaces = spaces;
        this.wikiRoots = wikiRoots;
        this.chatResolver = chatResolver;
        this.webSearchTool = webSearchTool;
        this.skillLoaderTool = skillLoaderTool;
        this.skillRegistry = skillRegistry;
        this.wikiTool = wikiTool;
        this.tasks = tasks;
        this.usageService = usageService;
        this.ragProperties = ragProperties;
    }

    public record ChatBody(String question, List<Long> spaceIds, Long spaceId, Integer topK, List<Map<String, Object>> history, Long modelId, Boolean enableWebSearch) {}

    @PostMapping(value = "/kb/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(@RequestBody ChatBody body) {
        // 登录校验：对话接口消耗模型额度，必须登录后使用（此前缺失，未登录也能调用）
        SecurityUtilsKb.login();
        // 工具线程会丢 Sa-Token 上下文，请求级绑定 userId 给待办工具
        final Long loginUserId = com.workbench.api.admin.SecurityUtils.getLoginUser().getUserId();
        if (body == null || !org.springframework.util.StringUtils.hasText(body.question())) {
            throw new ServiceException("问题不能为空");
        }
        SseEmitter emitter = new SseEmitter(120_000L);

        boolean webSearch = Boolean.TRUE.equals(body.enableWebSearch());
        // 解析回答模型（短路条件需要知道模型是否支持工具调用）
        var resolved = chatResolver.resolve(AiFeature.KB_CHAT_ANSWER, body.modelId());
        // Skills 渐进式披露：模型支持工具调用且存在自动触发 Skill 时，注入目录与 load_skill 工具
        boolean skillsActive = resolved.supportsToolCalling() && skillRegistry.hasAutoSkills();
        // 多轮查询改写：history 非空时把追问改写为可独立检索的问题（超时/异常/未绑定模型均降级原问题）
        String searchQuestion = body.question().trim();
        if (ragProperties.getRewrite().isEnabled() && body.history() != null && !body.history().isEmpty()) {
            searchQuestion = rewrite(searchQuestion, body.history());
        }

        List<Document> hits;
        try {
            List<Long> spaceIds = body.spaceIds();
            if (body.spaceId() != null) spaceIds = List.of(body.spaceId());
            hits = vectors.hybridSearch(searchQuestion,
                    body.topK() != null && body.topK() > 0 ? body.topK() : 5,
                    spaceIds);
        } catch (ServiceException e) {
            sendError(emitter, e.getMessage());
            return emitter;
        } catch (Exception e) {
            // 向量库不可用 / embedding 失败等
            sendError(emitter, "检索失败：" + rootMessage(e));
            return emitter;
        }

        // citations 事件先发
        List<Map<String, Object>> citations = new ArrayList<>();
        StringBuilder context = new StringBuilder();
        int idx = 1;
        for (Document d : hits) {
            Map<String, Object> meta = d.getMetadata();
            Map<String, Object> c = new LinkedHashMap<>();
            String fn = String.valueOf(meta.getOrDefault("file_name", ""));
            c.put("index", idx);
            c.put("documentId", String.valueOf(meta.getOrDefault("kb_document_id", "")));
            c.put("documentTitle", fn);
            c.put("fileName", fn);
            c.put("chunkNo", String.valueOf(meta.getOrDefault("chunk_no", "")));
            c.put("sectionPath", "");
            c.put("spaceId", String.valueOf(meta.getOrDefault("kb_space_id", "")));
            // Wiki 同步来源：任意 Wiki 根绑定空间都下发 wikiPath + wikiRootCode
            String spaceIdStr = String.valueOf(meta.getOrDefault("kb_space_id", ""));
            String rootCode = wikiRootCodeForSpace(spaceIdStr);
            if (rootCode != null && fn != null && !fn.isBlank()) {
                c.put("wikiPath", fn);
                c.put("wikiRootCode", rootCode);
            }
            c.put("content", abbreviate(d.getText(), 200));
            c.put("snippet", abbreviate(d.getText(), 160));
            c.put("sourceType", "kb");
            citations.add(c);
            context.append("[citation ").append(idx).append("]\n")
                    .append(d.getText()).append("\n\n");
            idx++;
        }
        try {
            emitter.send(SseEmitter.event().name("citations").data(toJson(Map.of("citations", citations))));
        } catch (Exception e) {
            return emitter;
        }

        // 空结果短路：不调用 LLM（联网/Skills/任务工具可用时跳过，否则模型没有机会调用工具）
        // 任务工具在 supportsToolCalling 时始终注入，故模型支持工具调用时也不可短路
        if (hits.isEmpty() && !webSearch && !skillsActive && !resolved.supportsToolCalling()) {
            usageService.record(com.workbench.api.admin.AiUsageService.RecordCmd.of(
                    "kb_chat_answer", body.modelId(), null, 0L, 0L, 0L, 0L));
            try {
                emitter.send(SseEmitter.event().name("delta").data(toJson(Map.of("content", ragProperties.getNoAnswerText()))));
                emitter.send(SseEmitter.event().name("done").data(toJson(Map.of("refused", true))));
            } catch (Exception ignored) {}
            emitter.complete();
            return emitter;
        }

        // 组 prompt：多轮历史 + 有引用带上下文，无引用也允许直接回答（提示词里注明）
        StringBuilder system = new StringBuilder();
        system.append("你是知识库问答助手。优先根据给出的引用回答；引用不足以回答时明确说明。");
        if (webSearch) {
            system.append("\n你可以调用 web_search 工具搜索互联网获取最新信息；")
                    .append("回答中使用网页信息时必须注明来源链接。");
        }
        if (skillsActive) {
            system.append(skillRegistry.catalog());
        }
        if (resolved.supportsToolCalling()) {
            system.append("\n你可以调用 add_task / list_open_tasks / complete_task 管理用户的待办任务")
                    .append("（与「待办」工作台、后台任务管理同步）。用户要记事、列待办、勾完成时优先用工具，不要只口头答应。");
            // LLM-wiki 文件工具：配合 llm_wiki Skill 做编译/查询/整理；未配置 wiki-root 时工具会返回引导文本
            system.append("\n你也可以调用 list_wiki / read_wiki / write_wiki / move_audit 操作 Wiki 磁盘真源")
                    .append("（可传 rootCode 选择根，默认根；raw/ 只读）。多 Wiki 根互不混库。")
                    .append("用户要「编译进 Wiki / 整理 Wiki」时先 load_skill 再用工具落盘。");
        }
        String historyBlock = historyBlock(body.history());
        String promptText = context.isEmpty()
                ? historyBlock + "问题：" + searchQuestion + "\n\n（知识库未检索到相关内容，请基于常识回答并注明）"
                : historyBlock + "请根据引用回答用户问题，回答中用 [citation n] 标注来源。\n\n引用：\n" + context + "问题：" + searchQuestion;

        try {
            long start = System.currentTimeMillis();
            java.util.concurrent.atomic.AtomicReference<org.springframework.ai.chat.metadata.Usage> latestUsage =
                    new java.util.concurrent.atomic.AtomicReference<>();
            // 显式开启 stream usage：确保 OpenAI 兼容供应商在末帧返回 token 统计；温度与思考力度由 resolved 统一提供
            org.springframework.ai.openai.OpenAiChatOptions.Builder options = resolved.optionsBuilder()
                    .streamOptions(org.springframework.ai.openai.OpenAiChatOptions.StreamOptions.builder()
                            .includeUsage(true).build());
            var promptSpec = resolved.client().prompt()
                    .options(options)
                    .system(system.toString())
                    .user(promptText);
            if (webSearch) {
                promptSpec.tools(webSearchTool);
            }
            if (skillsActive) {
                promptSpec.tools(skillLoaderTool);
            }
            if (resolved.supportsToolCalling()) {
                promptSpec.tools(new KbTaskTool(tasks, loginUserId));
                promptSpec.tools(wikiTool);
            }
            promptSpec.stream()
                    .chatResponse()
                    .subscribe(
                            response -> {
                                try {
                                    if (response != null && response.getMetadata() != null) {
                                        // usage 与文本独立：末帧往往只有 usage 无文本，取最新非空值
                                        var usage = response.getMetadata().getUsage();
                                        if (usage != null && usage.getTotalTokens() > 0) {
                                            latestUsage.set(usage);
                                        }
                                    }
                                    String token = extractDeltaText(response);
                                    if (token == null) return;
                                    emitter.send(SseEmitter.event().name("delta").data(toJson(Map.of("content", token))));
                                } catch (Exception ignored) {}
                            },
                            error -> sendError(emitter, "模型调用失败：" + rootMessage(error)),
                            () -> {
                                try {
                                    var usage = latestUsage.get();
                                    long pt = usage == null || usage.getPromptTokens() == null ? 0L : usage.getPromptTokens();
                                    long ct = usage == null || usage.getCompletionTokens() == null ? 0L : usage.getCompletionTokens();
                                    long tt = usage == null || usage.getTotalTokens() == null ? 0L : usage.getTotalTokens();
                                    usageService.record(com.workbench.api.admin.AiUsageService.RecordCmd.of(
                                            "kb_chat_answer", body.modelId(), resolved.modelName(),
                                            pt, ct, tt, System.currentTimeMillis() - start));
                                } catch (Exception ignored) {}
                                try {
                                    emitter.send(SseEmitter.event().name("done").data("{\"refused\":false}"));
                                } catch (Exception ignored) {}
                                emitter.complete();
                            });
        } catch (ServiceException e) {
            sendError(emitter, e.getMessage());
        } catch (Exception e) {
            sendError(emitter, "模型装配失败：" + rootMessage(e));
        }
        return emitter;
    }

    /** 若 spaceId 属于某个 Wiki 根绑定空间，返回 root code */
    private String wikiRootCodeForSpace(String spaceIdStr) {
        if (spaceIdStr == null || spaceIdStr.isBlank() || "null".equals(spaceIdStr)) return null;
        try {
            for (var vo : wikiRoots.listEnabled()) {
                Object sid = vo.get("spaceId");
                if (sid != null && spaceIdStr.equals(String.valueOf(sid))) {
                    return String.valueOf(vo.get("code"));
                }
                // 空间尚未 ensure 时按 name 匹配
                Object sname = vo.get("spaceName");
                if (sname != null) {
                    for (var sp : spaces.findAll()) {
                        if (sname.equals(sp.name) && spaceIdStr.equals(String.valueOf(sp.id))) {
                            return String.valueOf(vo.get("code"));
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    /** 从流式响应提取真正的回答增量：跳过空文本与 tool_calls 中间帧（联网搜索/工具调用时会出现） */
    private static String extractDeltaText(org.springframework.ai.chat.model.ChatResponse response) {
        if (response == null || response.getResult() == null) return null;
        var output = response.getResult().getOutput();
        if (output == null || output.hasToolCalls()) return null;
        String text = output.getText();
        return org.springframework.util.StringUtils.hasText(text) ? text : null;
    }

    /** 多轮历史块（对齐 personal-work：取最近 6 条，每条内容截 1200 字） */
    private static final int HISTORY_MAX_MESSAGES = 6;
    private static final int HISTORY_CONTENT_MAX = 1200;

    private static final String REWRITE_SYSTEM = """
            你是检索查询改写器。根据「对话历史」把用户最后的「追问」改写为一个不依赖上下文、可独立理解的检索问题。
            - 保留原意，补全代词与省略（如「它」「这个」「上面说的」指向的具体内容）
            - 只输出改写后的问题本身，不要任何解释、引号或前缀
            - 若追问本身已独立完整，原样输出""";

    /**
     * 多轮查询改写（对齐 personal-work QueryRewriter）：
     * 用功能绑定的改写模型做一次非流式调用；超时/异常/未绑定模型只 warn 并降级返回原始问题，不重试不阻断。
     */
    private String rewrite(String question, List<Map<String, Object>> history) {
        int turns = Math.max(ragProperties.getRewrite().getHistoryTurns(), 1);
        int from = Math.max(0, history.size() - turns * 2);
        StringBuilder hist = new StringBuilder();
        for (int i = from; i < history.size(); i++) {
            Map<String, Object> msg = history.get(i);
            if (msg == null) continue;
            String content = msg.get("content") == null ? "" : String.valueOf(msg.get("content")).trim();
            if (content.isEmpty()) continue;
            if (content.length() > 2000) content = content.substring(0, 2000) + "…";
            hist.append("assistant".equalsIgnoreCase(String.valueOf(msg.get("role"))) ? "助手" : "用户")
                    .append(": ").append(content).append('\n');
        }
        if (hist.isEmpty()) return question;

        long start = System.currentTimeMillis();
        java.util.concurrent.Future<String[]> future = java.util.concurrent.CompletableFuture.supplyAsync(() -> {
            var resolved = chatResolver.resolve(AiFeature.KB_QUERY_REWRITE);
            var response = resolved.client().prompt()
                    .system(REWRITE_SYSTEM)
                    .user("对话历史:\n" + hist + "\n追问: " + question)
                    .options(resolved.optionsBuilder())
                    .call()
                    .chatResponse();
            var usage = response == null || response.getMetadata() == null ? null : response.getMetadata().getUsage();
            long pt = usage == null || usage.getPromptTokens() == null ? 0L : usage.getPromptTokens();
            long ct = usage == null || usage.getCompletionTokens() == null ? 0L : usage.getCompletionTokens();
            long tt = usage == null || usage.getTotalTokens() == null ? 0L : usage.getTotalTokens();
            String text = response != null && response.getResult() != null
                    && response.getResult().getOutput() != null ? response.getResult().getOutput().getText() : null;
            return new String[]{text == null ? "" : text.trim(),
                    String.valueOf(resolved.modelId()), pt + "/" + ct + "/" + tt};
        });
        try {
            String[] r = future.get(Math.max(ragProperties.getRewrite().getTimeoutSeconds(), 1), java.util.concurrent.TimeUnit.SECONDS);
            String rewritten = r[0];
            usageService.record(com.workbench.api.admin.AiUsageService.RecordCmd.of(
                    "kb_query_rewrite", Long.valueOf(r[1]), null,
                    parseTok(r[2], 0), parseTok(r[2], 1), parseTok(r[2], 2),
                    System.currentTimeMillis() - start));
            if (org.springframework.util.StringUtils.hasText(rewritten) && !rewritten.equals(question)) {
                log.info("查询改写: 「{}」 -> 「{}」", question, rewritten);
                return rewritten;
            }
            return question;
        } catch (java.util.concurrent.TimeoutException e) {
            future.cancel(true);
            log.warn("查询改写超时，降级用原始问题: {}", question);
        } catch (Exception e) {
            log.warn("查询改写降级用原始问题: {}", rootMessage(e));
        }
        return question;
    }

    /** 解析 "p/c/t" 格式的 token 串 */
    private static long parseTok(String s, int idx) {
        if (s == null || s.isBlank()) return 0;
        try {
            return Long.parseLong(s.split("/")[idx]);
        } catch (Exception e) {
            return 0;
        }
    };

    private static String historyBlock(List<Map<String, Object>> history) {
        if (history == null || history.isEmpty()) return "";
        int from = Math.max(0, history.size() - HISTORY_MAX_MESSAGES);
        StringBuilder block = new StringBuilder("最近对话:\n");
        boolean added = false;
        for (int i = from; i < history.size(); i++) {
            Map<String, Object> msg = history.get(i);
            if (msg == null) continue;
            Object contentObj = msg.get("content");
            String content = contentObj == null ? "" : String.valueOf(contentObj);
            if (content.isBlank()) continue;
            String role = "assistant".equalsIgnoreCase(String.valueOf(msg.get("role"))) ? "助手" : "用户";
            String clipped = content.trim();
            if (clipped.length() > HISTORY_CONTENT_MAX) clipped = clipped.substring(0, HISTORY_CONTENT_MAX) + "…";
            block.append(role).append(": ").append(clipped).append('\n');
            added = true;
        }
        return added ? block.append('\n').toString() : "";
    }

    private static void sendError(SseEmitter emitter, String message) {
        try {
            emitter.send(SseEmitter.event().name("error").data(toJson(Map.of("message", message == null ? "回答生成失败" : message))));
        } catch (Exception ignored) {}
        emitter.complete();
    }

    private static String rootMessage(Throwable t) {
        Throwable cur = t;
        while (cur.getCause() != null && cur.getCause() != cur) cur = cur.getCause();
        return cur.getMessage() == null ? cur.getClass().getSimpleName() : cur.getMessage();
    }

    private static String abbreviate(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) + "…" : s;
    }

    private static final com.fasterxml.jackson.databind.ObjectMapper MAPPER =
            new com.fasterxml.jackson.databind.ObjectMapper();

    private static String toJson(Object o) {
        try {
            return MAPPER.writeValueAsString(o);
        } catch (Exception e) {
            return "{}";
        }
    }
}
