package com.workbench.api.websocket;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Service;

/**
 * 站内信推送服务（基于 WebSocket 会话管理广播/定向推送）
 */
@Service
public class NoticePushService {

    private final WsSessionManager sessionManager;

    public NoticePushService(WsSessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    /** 广播公告消息 */
    public void broadcastNotice(String title, String noticeType, String content) {
        sessionManager.broadcast(payload(title, noticeType, content, null));
    }

    /** 定向推送公告给指定用户（Sa-Token loginId） */
    public void sendNoticeTo(Object loginId, String title, String noticeType, String content) {
        sessionManager.sendToUser(normalizeLoginId(loginId), payload(title, noticeType, content, null));
    }

    /** 定向推送公告给指定用户，并携带来源 id（供前端去重） */
    public void sendNoticeTo(Object loginId, String title, String noticeType, String content, Object sourceId) {
        sessionManager.sendToUser(normalizeLoginId(loginId), payload(title, noticeType, content, sourceId));
    }

    /** 广播带跳转链接与来源 id 的站内通知（供模型上新等提醒，点击铃铛可直接跳转业务页） */
    public void broadcastNoticeWithLink(String title, String noticeType, String content, Object sourceId, String link) {
        broadcastNoticeWithLink(title, noticeType, content, sourceId, link, null);
    }

    /** 广播带跳转链接、来源 id 与业务标识（bizType，供前端按需刷新列表缓存）的站内通知 */
    public void broadcastNoticeWithLink(String title, String noticeType, String content, Object sourceId, String link, String bizType) {
        Map<String, Object> p = payload(title, noticeType, content, sourceId);
        if (link != null && !link.isEmpty()) {
            p.put("link", link);
        }
        if (bizType != null && !bizType.isEmpty()) {
            p.put("bizType", bizType);
        }
        sessionManager.broadcast(p);
    }

    /** 会话管理以 Sa-Token 存储的字符串形式 loginId 为键，数值型统一转字符串避免查找落空 */
    private Object normalizeLoginId(Object loginId) {
        return loginId instanceof Number number ? String.valueOf(number.longValue()) : loginId;
    }

    private Map<String, Object> payload(String title, String noticeType, String content, Object sourceId) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "notice");
        payload.put("title", title);
        payload.put("noticeType", noticeType);
        payload.put("content", content);
        payload.put("time", LocalDateTime.now().toString());
        if (sourceId != null) {
            payload.put("sourceId", sourceId);
        }
        return payload;
    }
}
