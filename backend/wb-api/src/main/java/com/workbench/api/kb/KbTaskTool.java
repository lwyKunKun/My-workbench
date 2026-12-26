package com.workbench.api.kb;

import com.workbench.infra.m4.TaskEntity;
import com.workbench.infra.m4.TaskJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * 工作台问答待办工具（请求级实例）：构造时绑定登录 userId，
 * 避免 Spring AI 工具线程丢失 Sa-Token 上下文。
 */
public class KbTaskTool {

    private static final Logger log = LoggerFactory.getLogger(KbTaskTool.class);
    private static final String STATUS_TODO = "0";
    private static final String STATUS_DONE = "2";
    private static final DateTimeFormatter LOCAL_DT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final TaskJpa tasks;
    private final Long userId;

    public KbTaskTool(TaskJpa tasks, Long userId) {
        this.tasks = tasks;
        this.userId = userId;
    }

    @Tool(name = "add_task", description = """
            把一件事记入待办任务（与「待办」工作台、后台任务管理共用同一份数据）。
            当用户说「记一下」「加待办」「提醒我」或明确要你记下后续要做的事时调用。
            只记可执行事项，不要把闲聊记进去。""")
    public String addTask(
            @ToolParam(description = "待办标题，一句话，不超过 200 字", required = true) String title,
            @ToolParam(description = "优先级：高 / 中 / 低，可空，默认中") String priority,
            @ToolParam(description = "截止日期，可选。支持 yyyy-MM-dd 或 yyyy-MM-dd HH:mm") String dueTime,
            @ToolParam(description = "备注/细节，可空") String content) {
        try {
            if (userId == null) return "请先登录后再记待办。";
            String t = title == null ? "" : title.trim();
            if (!StringUtils.hasText(t)) return "待办标题不能为空。";
            if (t.length() > 200) return "待办标题过长（最多 200 字）。";

            TaskEntity e = new TaskEntity();
            e.userId = userId;
            e.title = t;
            e.status = STATUS_TODO;
            e.priority = normalizePriority(priority);
            e.content = StringUtils.hasText(content) ? content.trim() : null;
            e.dueTime = parseDue(dueTime);
            e.remindSent = "0";
            e.createTime = Instant.now();
            e.createBy = "ai:kb";
            TaskEntity saved = tasks.save(e);
            log.info("AI 记待办 #{} userId={}", saved.id, userId);
            String due = saved.dueTime == null ? "无截止" : formatDue(saved.dueTime);
            return "✓ 待办已记（#" + saved.id + "，优先级" + priorityLabel(saved.priority)
                    + "，" + due + "）。可在「待办」工作台查看。";
        } catch (Exception ex) {
            log.warn("AI 记待办失败: {}", ex.getMessage());
            return "记待办失败：" + ex.getMessage();
        }
    }

    @Tool(name = "list_open_tasks", description = """
            列出当前用户未完成的待办（最多 20 条）。用户问待办清单或进度时调用。""")
    public String listOpenTasks() {
        try {
            if (userId == null) return "请先登录后再查看待办。";
            List<TaskEntity> rows = tasks.findByUserIdAndStatusNotOrderByPriorityAscIdDesc(userId, STATUS_DONE);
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
        } catch (Exception ex) {
            log.warn("AI 列待办失败: {}", ex.getMessage());
            return "读取待办失败：" + ex.getMessage();
        }
    }

    @Tool(name = "complete_task", description = """
            把某条待办标记为已完成。用户说「做完了」「勾掉」时调用。""")
    public String completeTask(
            @ToolParam(description = "待办 ID，见 list_open_tasks 返回的 #数字", required = true) long taskId) {
        try {
            if (userId == null) return "请先登录后再操作待办。";
            TaskEntity t = tasks.findById(taskId).orElse(null);
            if (t == null) return "待办 #" + taskId + " 不存在。";
            if (!userId.equals(t.userId)) return "无权操作他人的待办 #" + taskId + "。";
            if (STATUS_DONE.equals(t.status)) return "待办 #" + taskId + "「" + t.title + "」本来就是已完成。";
            t.status = STATUS_DONE;
            t.completedTime = Instant.now();
            t.updateTime = Instant.now();
            t.updateBy = "ai:kb";
            tasks.save(t);
            log.info("AI 完成待办 #{} userId={}", taskId, userId);
            return "✓ 已完成待办 #" + taskId + "「" + t.title + "」";
        } catch (Exception ex) {
            log.warn("AI 完成待办失败: {}", ex.getMessage());
            return "完成待办失败：" + ex.getMessage();
        }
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
