package com.workbench.ai;

import com.workbench.ai.ChatService.ChatEvent;
import com.workbench.domain.toolinv.ToolInvocation;
import com.workbench.domain.toolinv.ToolInvocationRepository;

import java.util.function.Consumer;
import java.util.function.Supplier;

/**
 * 工具追踪器（每轮请求一个实例）：
 *   ① 工具事件推进 SSE 通道（前端显示「正在读取项目信息…」）
 *   ② 工具调用落库 tool_invocations（agent 干了什么，一条条记）
 *
 * 事件经 unicast Sinks（带缓冲）merge 进 token 流——工具方法跑在
 * Spring AI 内部线程里，emit 并发安全由 sink 保证。
 */
public class ToolTracer {

    /** 工具事件的输出通道（emit 到 SSE）。 */
    public interface ToolEventSink {
        void emit(String type, String name, String summary);
    }

    private final Consumer<ChatEvent> sink;
    private final ToolInvocationRepository repo;
    private final String sessionId;
    private final boolean admin;
    private final Long userId;

    public ToolTracer(Consumer<ChatEvent> sink, ToolInvocationRepository repo,
                      String sessionId, boolean admin, Long userId) {
        this.sink = sink;
        this.repo = repo;
        this.sessionId = sessionId;
        this.admin = admin;
        this.userId = userId;
    }

    public boolean isAdmin() {
        return admin;
    }

    public Long userId() {
        return userId;
    }

    /** 工具开始（前端显示过程）。 */
    public void start(String tool, String summary) {
        sink.accept(new ChatEvent("tool_start", json(tool, summary)));
    }

    /** 工具结束（前端标记完成 + 落库）。 */
    public void done(String tool, String summary, boolean ok, long elapsedMs, String resultText) {
        sink.accept(new ChatEvent("tool_result", json(tool, summary)));
        try {
            repo.append(new com.workbench.domain.toolinv.ToolInvocation(
                    null, sessionId, null, tool, "{}",
                    resultText == null ? "" : resultText.substring(0, Math.min(resultText.length(), 500)),
                    ok ? "ok" : "error", elapsedMs, java.time.Instant.now()));
        } catch (Exception e) {
            // 落库失败不影响对话
        }
    }

    /**
     * 统一的追踪包装：start → 执行 → done（含异常），返回结果。
     */
    public String run(String tool, String summary, Supplier<String> body) {
        long t0 = System.currentTimeMillis();
        start(tool, summary);
        boolean ok = true;
        String result;
        try {
            result = body.get();
        } catch (RuntimeException e) {
            ok = false;
            result = "异常: " + e.getMessage();
            done(tool, summary + "（失败）", ok, System.currentTimeMillis() - t0, result);
            throw e;
        }
        done(tool, summary, ok, System.currentTimeMillis() - t0, result);
        return result;
    }

    private static String json(String name, String summary) {
        String escName = name.replace("\\", "\\\\").replace("\"", "\\\"");
        String escSum = summary == null ? "" : summary.replace("\\", "\\\\")
                .replace("\"", "\\\"").replace("\n", " ");
        return "{\"name\":\"" + escName + "\",\"summary\":\"" + escSum + "\"}";
    }
}
