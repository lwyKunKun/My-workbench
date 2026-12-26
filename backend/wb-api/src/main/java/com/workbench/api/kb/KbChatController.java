package com.workbench.api.kb;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.common.exception.ServiceException;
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

    private final KbVectorService vectors;
    private final AiChatModelResolver chatResolver;
    private final WebSearchTool webSearchTool;
    private final com.workbench.api.admin.AiUsageService usageService;

    public KbChatController(KbVectorService vectors, AiChatModelResolver chatResolver,
                            WebSearchTool webSearchTool, com.workbench.api.admin.AiUsageService usageService) {
        this.vectors = vectors;
        this.chatResolver = chatResolver;
        this.webSearchTool = webSearchTool;
        this.usageService = usageService;
    }

    public record ChatBody(String question, List<Long> spaceIds, Long spaceId, Integer topK, List<Map<String, Object>> history, Long modelId, Boolean enableWebSearch) {}

    @PostMapping(value = "/kb/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(@RequestBody ChatBody body) {
        // 登录校验：对话接口消耗模型额度，必须登录后使用（此前缺失，未登录也能调用）
        SecurityUtilsKb.login();
        if (body == null || !org.springframework.util.StringUtils.hasText(body.question())) {
            throw new ServiceException("问题不能为空");
        }
        SseEmitter emitter = new SseEmitter(120_000L);

        List<Document> hits;
        try {
            List<Long> spaceIds = body.spaceIds();
            if (body.spaceId() != null) spaceIds = List.of(body.spaceId());
            hits = vectors.hybridSearch(body.question().trim(),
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

        // 组 prompt：多轮历史 + 有引用带上下文，无引用也允许直接回答（提示词里注明）
        StringBuilder system = new StringBuilder();
        system.append("你是知识库问答助手。优先根据给出的引用回答；引用不足以回答时明确说明。");
        boolean webSearch = Boolean.TRUE.equals(body.enableWebSearch());
        if (webSearch) {
            system.append("\n你可以调用 web_search 工具搜索互联网获取最新信息；")
                    .append("回答中使用网页信息时必须注明来源链接。");
        }
        String historyBlock = historyBlock(body.history());
        String promptText = context.isEmpty()
                ? historyBlock + "问题：" + body.question().trim() + "\n\n（知识库未检索到相关内容，请基于常识回答并注明）"
                : historyBlock + "请根据引用回答用户问题，回答中用 [citation n] 标注来源。\n\n引用：\n" + context + "问题：" + body.question().trim();

        try {
            // 用户在模型选择器里选中的模型优先（未选则用功能绑定默认）
            var resolved = chatResolver.resolve(AiFeature.KB_CHAT_ANSWER, body.modelId());
            long start = System.currentTimeMillis();
            java.util.concurrent.atomic.AtomicReference<org.springframework.ai.chat.metadata.Usage> latestUsage =
                    new java.util.concurrent.atomic.AtomicReference<>();
            // 显式开启 stream usage：确保 OpenAI 兼容供应商在末帧返回 token 统计
            org.springframework.ai.openai.OpenAiChatOptions.Builder options = org.springframework.ai.openai.OpenAiChatOptions.builder()
                    .model(resolved.modelKey())
                    // temperature 显式 1.0：部分端点只允许 1，同场景壳
                    .temperature(1.0)
                    .streamOptions(org.springframework.ai.openai.OpenAiChatOptions.StreamOptions.builder()
                            .includeUsage(true).build());
            var promptSpec = resolved.client().prompt()
                    .options(options)
                    .system(system.toString())
                    .user(promptText);
            if (webSearch) {
                promptSpec.tools(webSearchTool);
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
