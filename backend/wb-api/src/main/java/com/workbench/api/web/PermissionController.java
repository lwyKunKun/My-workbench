package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.actlog.ActLogService;
import com.workbench.application.authority.AuthorityService;
import com.workbench.domain.authority.PermissionRequest;
import com.workbench.domain.authority.WriteLog;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 权限门 API：审批队列 + 决定。
 * decide 返回 feedback 文本——前端把它作为「用户侧续聊消息」发回会话，
 * agent 据此继续/收尾（两段式人机共批，无阻塞等待）。
 */
@RestController
public class PermissionController {

    private final AuthorityService authority;
    private final ActLogService actLogs;

    public PermissionController(AuthorityService authority, ActLogService actLogs) {
        this.authority = authority;
        this.actLogs = actLogs;
    }

    /** 挂起的写权限申请（会话维度；会话空则返回全局队列）。 */
    @GetMapping("/api/chat/permissions")
    public List<PermissionRequest> pending(@RequestParam(required = false) String sessionId) {
        return authority.pendingFor(sessionId);
    }

    /** 批准/拒绝（管理员职责）。返回 feedback 供前端续聊。 */
    @PostMapping("/api/chat/permissions/{id}/decide")
    public Map<String, Object> decide(@PathVariable String id,
                                      @RequestBody Map<String, Object> body,
                                      Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("写入审批仅管理员可操作");
        }
        boolean approved = Boolean.TRUE.equals(body.get("approve"));
        String feedback = authority.decide(id, approved);
        actLogs.record(null, c.userId(), "admin", approved ? "批准写入" : "拒绝写入", id);
        return Map.of("id", id, "approved", approved, "feedback", feedback);
    }

    /** 最近写痕。 */
    @GetMapping("/api/writes")
    public List<WriteLog> writes(@RequestParam(required = false) String scene,
                                 @RequestParam(defaultValue = "50") int limit) {
        return authority.recentWrites(scene, limit);
    }

    /** 分档规则表（authority 面板）。 */
    @GetMapping("/api/authority/rules")
    public Map<String, Object> rules() {
        return authority.rules();
    }

    /**
     * 机主的面板直写（勾待办等人的操作）：不走权限门，留写痕。
     * path 相对记忆仓库根（如 _共享记忆/_待办.md）。
     */
    @PostMapping("/api/memory/write")
    public Map<String, String> ownerWrite(@RequestBody Map<String, String> body) {
        var out = authority.ownerWrite(body.getOrDefault("path", ""),
                body.getOrDefault("content", ""));
        return Map.of("result", out.message());
    }
}
