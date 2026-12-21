package com.workbench.api.websocket;

import java.util.Map;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * WebSocket 消息处理器：连接注册、心跳（ping→pong）、关闭注销
 */
@Component
public class MessageHandler extends TextWebSocketHandler {

    private final WsSessionManager sessionManager;

    public MessageHandler(WsSessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        Object loginId = session.getAttributes().get(AuthHandshakeInterceptor.LOGIN_ID_KEY);
        sessionManager.connect(loginId, session);
        sessionManager.sendToUser(loginId,
                Map.of("type", "welcome", "msg", "连接成功", "online", sessionManager.onlineCount()));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        String payload = message.getPayload();
        // 心跳：客户端发 ping，服务端回 pong
        if ("ping".equals(payload)) {
            WsSessionManager.send(session, "pong");
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Object loginId = session.getAttributes().get(AuthHandshakeInterceptor.LOGIN_ID_KEY);
        if (loginId != null) {
            sessionManager.disconnect(loginId, session);
        }
    }
}
