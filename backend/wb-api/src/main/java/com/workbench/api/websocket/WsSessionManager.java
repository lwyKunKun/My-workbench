package com.workbench.api.websocket;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.locks.ReentrantLock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import tools.jackson.databind.ObjectMapper;

/**
 * WebSocket 会话管理（loginId → 多连接，支持同一账号多端同时在线）
 */
@Component
public class WsSessionManager {

    private static final Logger log = LoggerFactory.getLogger(WsSessionManager.class);

    private static final Map<Object, Set<WebSocketSession>> SESSIONS = new ConcurrentHashMap<>();

    /**
     * 发送锁按 session 存放于 session attributes（生命周期随 session，无需清理）；
     * 显式 ReentrantLock 串行化同一会话的并发写
     */
    private static final String SEND_LOCK_KEY = WsSessionManager.class.getName() + ".SEND_LOCK";

    private final ObjectMapper objectMapper;

    public WsSessionManager(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /** 注册连接 */
    public void connect(Object loginId, WebSocketSession session) {
        SESSIONS.computeIfAbsent(loginId, k -> new CopyOnWriteArraySet<>()).add(session);
        log.info("WebSocket 连接建立：loginId={}，当前在线连接数={}", loginId, onlineCount());
    }

    /** 注销连接 */
    public void disconnect(Object loginId, WebSocketSession session) {
        Set<WebSocketSession> sessions = SESSIONS.get(loginId);
        if (sessions != null) {
            sessions.remove(session);
            if (sessions.isEmpty()) {
                SESSIONS.remove(loginId);
            }
        }
        log.info("WebSocket 连接关闭：loginId={}，当前在线连接数={}", loginId, onlineCount());
    }

    /** 广播消息（所有在线连接） */
    public void broadcast(Object payload) {
        String text = toJson(payload);
        SESSIONS.values().forEach(sessions -> sessions.forEach(session -> send(session, text)));
    }

    /** 定向发送（指定 loginId 的全部连接） */
    public void sendToUser(Object loginId, Object payload) {
        String text = toJson(payload);
        Set<WebSocketSession> sessions = SESSIONS.get(loginId);
        if (sessions != null) {
            sessions.forEach(session -> send(session, text));
        }
    }

    /** 当前在线连接总数 */
    public int onlineCount() {
        return SESSIONS.values().stream().mapToInt(Set::size).sum();
    }

    /** 加锁串行发送（同一 session 的消息严格串行；广播与心跳复用） */
    static void send(WebSocketSession session, String text) {
        if (session == null || !session.isOpen()) {
            return;
        }
        ReentrantLock lock = (ReentrantLock) session.getAttributes()
                .computeIfAbsent(SEND_LOCK_KEY, k -> new ReentrantLock());
        lock.lock();
        try {
            session.sendMessage(new TextMessage(text));
        } catch (IOException e) {
            log.warn("WebSocket 消息发送失败，移除失效连接：{}", e.getMessage());
        } finally {
            lock.unlock();
        }
    }

    private String toJson(Object payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            return String.valueOf(payload);
        }
    }
}
