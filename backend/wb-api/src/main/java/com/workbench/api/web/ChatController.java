package com.workbench.api.web;

import com.workbench.ai.ChatService;
import com.workbench.ai.ChatService.ChatEvent;
import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.domain.chat.ChatMessage;
import com.workbench.domain.chat.ChatSession;
import com.workbench.domain.toolinv.ToolInvocation;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;

import java.util.List;
import java.util.Map;

@RestController
public class ChatController {

    private final ChatService chat;

    public ChatController(ChatService chat) {
        this.chat = chat;
    }

    @GetMapping("/api/chat/sessions")
    public List<ChatSession> sessions(@RequestParam String scene, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return chat.sessionsOf(scene, c.isAdmin() ? null : c.userId());
    }

    @PostMapping("/api/chat/sessions")
    public ChatSession create(@RequestBody Map<String, String> body, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return chat.createSession(body.getOrDefault("sceneId", ""),
                body.get("title"), c.userId());
    }

    /** 钉住为场景常驻会话（钉新自动取消旧）。 */
    @PostMapping("/api/chat/sessions/{id}/pin")
    public Map<String, Object> pin(@PathVariable String id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        chat.pin(id, c.userId(), c.isAdmin());
        return Map.of("pinned", true);
    }

    /** 取消钉住。 */
    @PostMapping("/api/chat/sessions/{id}/unpin")
    public Map<String, Object> unpin(@PathVariable String id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        chat.unpin(id, c.userId(), c.isAdmin());
        return Map.of("pinned", false);
    }

    @GetMapping("/api/chat/sessions/{id}/messages")
    public List<ChatMessage> messages(@PathVariable String id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return chat.messagesOf(id, c.userId(), c.isAdmin());
    }

    /** 会话工具调用时间线（落库记录，供面板回放）。 */
    @GetMapping("/api/chat/sessions/{id}/tools")
    public List<ToolInvocation> tools(@PathVariable String id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return chat.toolsOf(id, c.userId(), c.isAdmin());
    }

    /** 发送消息 → SSE 流（event: token/done/error，data: JSON）。 */
    @PostMapping(value = "/api/chat/sessions/{id}/send", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> send(@PathVariable String id,
                                              @RequestBody Map<String, String> body,
                                              Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        String content = body.getOrDefault("content", "").trim();
        if (content.isEmpty()) {
            throw new IllegalArgumentException("content 必填");
        }
        return chat.send(id, content, c.userId(), c.isAdmin())
                .map(ev -> ServerSentEvent.<String>builder()
                        .event(ev.type())
                        .data("{\"text\":"
                                + com.fasterxml.jackson.databind.node.TextNode.valueOf(
                                        ev.text() == null ? "" : ev.text()).toString()
                                + "}")
                        .build());
    }
}
