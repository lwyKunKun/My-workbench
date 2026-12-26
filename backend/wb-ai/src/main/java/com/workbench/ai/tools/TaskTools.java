package com.workbench.ai.tools;

import com.workbench.ai.ToolTracer;
import com.workbench.domain.user.User;
import com.workbench.domain.user.UserRepository;
import com.workbench.infra.m4.TaskEntity;
import com.workbench.infra.m4.TaskJpa;
import com.workbench.infra.sys.SysUserJpa;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * 场景对话待办工具：读写后台/场景共用的 pw_task 单一真源。
 * 用户桥接：场景 users.id → username → sys_user.user_id（与 TodoPanel /api/scene-task 同口径）。
 */
public class TaskTools {

    private static final String STATUS_TODO = "0";
    private static final String STATUS_DONE = "2";
    private static final DateTimeFormatter LOCAL_DT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final TaskJpa tasks;
    private final UserRepository sceneUsers;
    private final SysUserJpa sysUsers;
    private final ToolTracer tracer;
    private final Long sceneUserId;
    private final boolean admin;

    public TaskTools(TaskJpa tasks, UserRepository sceneUsers, SysUserJpa sysUsers,
                     ToolTracer tracer, Long sceneUserId, boolean admin) {
        this.tasks = tasks;
        this.sceneUsers = sceneUsers;
        this.sysUsers = sysUsers;
        this.tracer = tracer;
        this.sceneUserId = sceneUserId;
        this.admin = admin;
    }

    @Tool(description = "把一件事记入待办任务（与场景待办面板、后台「任务管理」共用同一份数据）。"
            + "当用户说「记一下」「加待办」「提醒我」「todo」或明确要你记下后续要做的事时调用。"
            + "只记可执行事项，不要把闲聊或已完成的事记进去。")
    public String addTask(
            @ToolParam(description = "待办标题，一句话，不超过 200 字") String title,
            @ToolParam(description = "优先级：高 / 中 / 低，可空，默认中") String priority,
            @ToolParam(description = "截止日期，可选。支持 yyyy-MM-dd 或 yyyy-MM-dd HH:mm；空表示无截止") String dueTime,
            @ToolParam(description = "备注/细节，可空") String content) {
        return tracer.run("add_task", "记待办", () -> {
            Long uid = resolveBackendUserId();
            if (uid == null) {
                return "⛔ 当前场景账号未绑定后台用户，无法写入待办。请先在后台「用户管理」创建同名账号。";
            }
            String t = title == null ? "" : title.trim();
            if (t.isEmpty()) return "⛔ 待办标题不能为空";
            if (t.length() > 200) return "⛔ 待办标题过长（最多 200 字）";

            TaskEntity e = new TaskEntity();
            e.userId = uid;
            e.title = t;
            e.status = STATUS_TODO;
            e.priority = normalizePriority(priority);
            e.content = content == null || content.isBlank() ? null : content.trim();
            e.dueTime = parseDue(dueTime);
            e.remindSent = "0";
            e.createTime = Instant.now();
            e.createBy = "ai:scene";
            TaskEntity saved = tasks.save(e);
            String due = saved.dueTime == null ? "无截止" : formatDue(saved.dueTime);
            return "✓ 待办已记（#" + saved.id + "，优先级" + priorityLabel(saved.priority)
                    + "，" + due + "）。场景待办面板与后台任务管理同步可见。";
        });
    }

    @Tool(description = "列出当前用户未完成的待办（最多 20 条）。用户问「我有哪些待办」「待办进度」时调用。")
    public String listOpenTasks() {
        return tracer.run("list_open_tasks", "列待办", () -> {
            Long uid = resolveBackendUserId();
            if (uid == null) {
                return "⛔ 当前场景账号未绑定后台用户，无法读取待办。";
            }
            List<TaskEntity> rows = tasks.findByUserIdAndStatusNotOrderByPriorityAscIdDesc(uid, STATUS_DONE);
            if (rows.isEmpty()) return "当前没有未完成待办。";
            StringBuilder sb = new StringBuilder("未完成待办（共 ").append(rows.size()).append(" 条）：\n");
            int n = 0;
            for (TaskEntity t : rows) {
                if (n++ >= 20) {
                    sb.append("…其余 ").append(rows.size() - 20).append(" 条省略\n");
                    break;
                }
                sb.append("- #").append(t.id).append(' ')
                        .append('[').append(priorityLabel(t.priority)).append("] ")
                        .append(t.title);
                if (t.dueTime != null) sb.append("（截止 ").append(formatDue(t.dueTime)).append('）');
                sb.append('\n');
            }
            return sb.toString().trim();
        });
    }

    @Tool(description = "把某条待办标记为已完成。用户说「做完了」「勾掉」「完成待办 #id」时调用。")
    public String completeTask(
            @ToolParam(description = "待办 ID，见 listOpenTasks 返回的 #数字") long taskId) {
        return tracer.run("complete_task", "完成 #" + taskId, () -> {
            Long uid = resolveBackendUserId();
            if (uid == null) return "⛔ 当前场景账号未绑定后台用户，无法操作待办。";
            TaskEntity t = tasks.findById(taskId).orElse(null);
            if (t == null) return "⛔ 待办 #" + taskId + " 不存在";
            if (!uid.equals(t.userId) && !admin) return "⛔ 无权操作他人的待办 #" + taskId;
            if (STATUS_DONE.equals(t.status)) return "待办 #" + taskId + "「" + t.title + "」本来就是已完成。";
            t.status = STATUS_DONE;
            t.completedTime = Instant.now();
            t.updateTime = Instant.now();
            t.updateBy = "ai:scene";
            tasks.save(t);
            return "✓ 已完成待办 #" + taskId + "「" + t.title + "」";
        });
    }

    @Tool(description = "修改某条未完成待办的标题或备注。用户要改措辞、补充细节时调用。")
    public String updateTask(
            @ToolParam(description = "待办 ID") long taskId,
            @ToolParam(description = "新标题；空表示不改标题") String title,
            @ToolParam(description = "新备注；空表示不改备注") String content) {
        return tracer.run("update_task", "改待办 #" + taskId, () -> {
            Long uid = resolveBackendUserId();
            if (uid == null) return "⛔ 当前场景账号未绑定后台用户，无法操作待办。";
            TaskEntity t = tasks.findById(taskId).orElse(null);
            if (t == null) return "⛔ 待办 #" + taskId + " 不存在";
            if (!uid.equals(t.userId) && !admin) return "⛔ 无权操作他人的待办 #" + taskId;
            boolean changed = false;
            if (title != null && !title.isBlank()) {
                String nt = title.trim();
                if (nt.length() > 200) return "⛔ 标题过长（最多 200 字）";
                t.title = nt;
                changed = true;
            }
            if (content != null && !content.isBlank()) {
                t.content = content.trim();
                changed = true;
            }
            if (!changed) return "没有要改的内容。";
            t.updateTime = Instant.now();
            t.updateBy = "ai:scene";
            tasks.save(t);
            return "✓ 已更新待办 #" + taskId + "「" + t.title + "」";
        });
    }

    private Long resolveBackendUserId() {
        if (sceneUserId == null) return null;
        User su = sceneUsers.findById(sceneUserId).orElse(null);
        if (su == null || su.username() == null) return null;
        return sysUsers.findByUserNameAndDelFlag(su.username(), "0")
                .map(u -> u.userId)
                .orElse(null);
    }

    private static String normalizePriority(String p) {
        if (p == null || p.isBlank()) return "1";
        String v = p.trim();
        if ("0".equals(v) || v.contains("高") || "high".equalsIgnoreCase(v)) return "0";
        if ("2".equals(v) || v.contains("低") || "low".equalsIgnoreCase(v)) return "2";
        return "1";
    }

    private static String priorityLabel(String p) {
        if ("0".equals(p)) return "高";
        if ("2".equals(p)) return "低";
        return "中";
    }

    private static Instant parseDue(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String s = raw.trim().replace('T', ' ');
        try {
            if (s.length() <= 10) {
                LocalDate d = LocalDate.parse(s.substring(0, 10));
                return d.atTime(23, 59).atZone(ZoneId.systemDefault()).toInstant();
            }
            LocalDateTime dt = LocalDateTime.parse(s.substring(0, Math.min(16, s.length())),
                    DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"));
            return dt.atZone(ZoneId.systemDefault()).toInstant();
        } catch (Exception e) {
            return null;
        }
    }

    private static String formatDue(Instant instant) {
        return LocalDateTime.ofInstant(instant, ZoneId.systemDefault()).format(LOCAL_DT);
    }
}
