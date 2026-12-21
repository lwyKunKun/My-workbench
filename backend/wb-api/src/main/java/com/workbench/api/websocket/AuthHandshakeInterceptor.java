package com.workbench.api.websocket;

import java.util.Map;

import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

import cn.dev33.satoken.stp.StpUtil;

/**
 * WebSocket 握手认证拦截器：
 * 握手请求无法携带自定义 header，token 从 query 参数 "Authorization"（裸值，无 Bearer 前缀）读取，
 * 校验通过后将 loginId 写入 attributes 供 Handler 使用，失败拒绝握手。
 */
@Component
public class AuthHandshakeInterceptor implements HandshakeInterceptor {

    /** 握手成功后 attributes 中 loginId 的键 */
    public static final String LOGIN_ID_KEY = "loginId";

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
                                   WebSocketHandler wsHandler, Map<String, Object> attributes) {
        try {
            String token = StringUtils.hasText(request.getURI().getQuery())
                    ? extractQueryParam(request.getURI().getQuery(), "Authorization")
                    : null;
            if (!StringUtils.hasText(token)) {
                return false;
            }
            Object loginId = StpUtil.getLoginIdByToken(token);
            if (loginId == null) {
                return false;
            }
            attributes.put(LOGIN_ID_KEY, loginId);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
                               WebSocketHandler wsHandler, Exception exception) {
        // 无需处理
    }

    private String extractQueryParam(String query, String name) {
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && name.equals(pair.substring(0, eq))) {
                return pair.substring(eq + 1);
            }
        }
        return null;
    }
}
