package com.workbench.api.websocket;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

/**
 * WebSocket 配置：端点 /websocket/message?Authorization={token}
 * （握手认证由 AuthHandshakeInterceptor 负责，SaInterceptor 未拦截该路径；
 *   Spring Security 侧 /websocket/** 落在 anyRequest().permitAll()）
 */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final MessageHandler messageHandler;
    private final AuthHandshakeInterceptor authHandshakeInterceptor;

    public WebSocketConfig(MessageHandler messageHandler, AuthHandshakeInterceptor authHandshakeInterceptor) {
        this.messageHandler = messageHandler;
        this.authHandshakeInterceptor = authHandshakeInterceptor;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(messageHandler, "/websocket/message")
                .addInterceptors(authHandshakeInterceptor)
                .setAllowedOrigins("*");
    }
}
