package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.infra.m4.TaskEntity;
import com.workbench.infra.m4.TaskJpa;
import com.workbench.infra.sys.SysUserEntity;
import com.workbench.infra.sys.SysUserJpa;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 场景侧任务接口（JWT 鉴权）：把场景待办面板与后台「任务管理」统一到 pw_task 单一真源。
 * 用户桥接：场景 JWT 的 username → sys_user（del_flag=0）的 user_id 作为 pw_task.userId，
 * 与后台 M4ContentService 的 SecurityUtils.getLoginUser().getUserId() 同一 ID 空间。
 */
@RestController
@RequestMapping("/api/scene-task")
public class SceneTaskController {

    /** 与后台任务管理一致的状态语义：0 待办 / 2 已完成（completedTime 同步） */
    private static final String STATUS_TODO = "0";
    private static final String STATUS_DONE = "2";

    private final TaskJpa tasks;
    private final SysUserJpa sysUsers;

    public SceneTaskController(TaskJpa tasks, SysUserJpa sysUsers) {
        this.tasks = tasks;
        this.sysUsers = sysUsers;
    }

    /** 面板列表：未完成 + 近 3 天完成的任务（与后台共用同一份数据） */
    @GetMapping
    public Map<String, Object> list(org.springframework.security.core.Authentication authentication) {
        Long userId = requireBackendUserId(authentication);
        Instant doneAfter = Instant.now().minus(3, ChronoUnit.DAYS);
        List<TaskEntity> rows = tasks.findByUserIdAndStatusNotOrderByPriorityAscIdDesc(userId, STATUS_DONE);
        List<TaskEntity> doneRows = tasks.findByUserIdAndStatusAndCompletedTimeAfterOrderByCompletedTimeDesc(
                userId, STATUS_DONE, doneAfter);
        List<Map<String, Object>> items = new ArrayList<>();
        for (TaskEntity t : rows) items.add(vo(t));
        for (TaskEntity t : doneRows) items.add(vo(t));
        return Map.of("items", items);
    }

    /** 面板加一条：默认普通优先级、未完成 */
    @PostMapping
    public Map<String, Object> add(org.springframework.security.core.Authentication authentication,
                                   @RequestBody Map<String, Object> body) {
        Long userId = requireBackendUserId(authentication);
        String title = body == null || body.get("title") == null ? "" : String.valueOf(body.get("title")).trim();
        if (title.isEmpty()) throw new IllegalArgumentException("待办内容不能为空");
        if (title.length() > 200) throw new IllegalArgumentException("待办内容过长（最多 200 字）");
        TaskEntity t = new TaskEntity();
        t.userId = userId;
        t.title = title;
        t.status = STATUS_TODO;
        t.priority = "1";
        t.createTime = Instant.now();
        try { t.createBy = "scene:" + usernameOf(authentication); } catch (Exception ignored) {}
        return vo(tasks.save(t));
    }

    /** 面板更新：改文本 / 勾选完成与取消完成（done ↔ completedTime 同步，语义同后台） */
    @PutMapping("/{id:\\d+}")
    public Map<String, Object> update(org.springframework.security.core.Authentication authentication,
                                      @PathVariable Long id, @RequestBody Map<String, Object> body) {
        Long userId = requireBackendUserId(authentication);
        TaskEntity t = tasks.findById(id).orElseThrow(() -> new java.util.NoSuchElementException("待办不存在"));
        if (!userId.equals(t.userId)) throw new IllegalArgumentException("无权操作该待办");
        if (body != null && body.containsKey("title")) {
            String title = body.get("title") == null ? "" : String.valueOf(body.get("title")).trim();
            if (title.isEmpty()) throw new IllegalArgumentException("待办内容不能为空");
            if (title.length() > 200) throw new IllegalArgumentException("待办内容过长（最多 200 字）");
            t.title = title;
        }
        if (body != null && body.containsKey("done")) {
            boolean done = Boolean.TRUE.equals(body.get("done")) || "true".equalsIgnoreCase(String.valueOf(body.get("done")));
            if (done && !STATUS_DONE.equals(t.status)) {
                t.status = STATUS_DONE;
                t.completedTime = Instant.now();
            } else if (!done && STATUS_DONE.equals(t.status)) {
                t.status = STATUS_TODO;
                t.completedTime = null;
            }
        }
        t.updateTime = Instant.now();
        return vo(tasks.save(t));
    }

    @DeleteMapping("/{id:\\d+}")
    public Map<String, Object> delete(org.springframework.security.core.Authentication authentication,
                                      @PathVariable Long id) {
        Long userId = requireBackendUserId(authentication);
        TaskEntity t = tasks.findById(id).orElseThrow(() -> new java.util.NoSuchElementException("待办不存在"));
        if (!userId.equals(t.userId)) throw new IllegalArgumentException("无权操作该待办");
        tasks.deleteById(id);
        return Map.of("deleted", id);
    }

    /** 场景账号 → 后台 sys_user 桥接；自注册且未建后台账号的用户给出明确指引 */
    private Long requireBackendUserId(org.springframework.security.core.Authentication authentication) {
        Caller c = JwtAuthFilter.callerOf(authentication);
        SysUserEntity su = sysUsers.findByUserNameAndDelFlag(c.username(), "0").orElse(null);
        if (su == null) {
            throw new IllegalArgumentException("当前场景账号未绑定后台用户，请先在后台「用户管理」创建同名账号");
        }
        return su.userId;
    }

    private String usernameOf(org.springframework.security.core.Authentication authentication) {
        try { return JwtAuthFilter.callerOf(authentication).username(); } catch (Exception e) { return ""; }
    }

    private Map<String, Object> vo(TaskEntity t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.id);
        m.put("title", t.title);
        m.put("done", STATUS_DONE.equals(t.status));
        m.put("priority", t.priority);
        m.put("status", t.status);
        m.put("dueTime", t.dueTime);
        m.put("completedTime", t.completedTime);
        m.put("createTime", t.createTime);
        m.put("source", t.createBy != null && t.createBy.startsWith("scene:") ? "scene" : "admin");
        return m;
    }
}
