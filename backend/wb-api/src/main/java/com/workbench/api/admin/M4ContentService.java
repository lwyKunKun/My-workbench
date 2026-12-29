package com.workbench.api.admin;

import com.workbench.api.websocket.NoticePushService;
import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.GitHubRepoEntity;
import com.workbench.infra.m4.GitHubRepoJpa;
import com.workbench.infra.m4.TaskEntity;
import com.workbench.infra.m4.TaskJpa;
import com.workbench.infra.m4.TaskReminderEntity;
import com.workbench.infra.m4.TaskReminderJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.Map;
import java.util.Arrays;
import java.util.List;

/** M4 内容：GitHub 项目库 + 任务待办（含到期提醒经 WebSocket 定向推送）。 */
@Service
public class M4ContentService {

    private final GitHubRepoJpa repos;
    private final TaskJpa tasks;
    private final TaskReminderJpa reminders;
    private final NoticePushService noticePush;

    public M4ContentService(GitHubRepoJpa repos, TaskJpa tasks, TaskReminderJpa reminders,
                            NoticePushService noticePush) {
        this.repos = repos;
        this.tasks = tasks;
        this.reminders = reminders;
        this.noticePush = noticePush;
    }

    // ---------- GitHub 项目库 ----------

    public TableDataInfo<GitHubRepoEntity> pageRepos(String keyword, String language, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<GitHubRepoEntity> page = repos.search(n(keyword), n(language), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public GitHubRepoEntity getRepo(Long id) {
        return repos.findById(id).orElseThrow(() -> new ServiceException("项目不存在"));
    }

    @Transactional
    public void addRepo(GitHubRepoEntity g) {
        if (!StringUtils.hasText(g.repoUrl)) throw new ServiceException("仓库地址必填");
        if (!StringUtils.hasText(g.title)) throw new ServiceException("标题必填");
        if (repos.existsByRepoUrl(g.repoUrl.trim())) throw new ServiceException("该仓库已在项目库中");
        if (!StringUtils.hasText(g.owner) || !StringUtils.hasText(g.repoName)) {
            try {
                String[] or = GitHubRemoteFetcher.parseOwnerRepo(g.repoUrl);
                if (!StringUtils.hasText(g.owner)) g.owner = or[0];
                if (!StringUtils.hasText(g.repoName)) g.repoName = or[1];
            } catch (Exception ignored) {
                // URL 非标准 GitHub 地址时不阻断收藏，巡检或刷新时会再补解析
            }
        }
        if (g.sortOrder == null) g.sortOrder = 0;
        /* 新增收藏默认不监控（列表「更新订阅」可再打开）；避免接口漏传时落到实体旧默认 1 */
        if (!StringUtils.hasText(g.watchEnabled) || !g.watchEnabled.matches("[01]")) {
            g.watchEnabled = "0";
        }
        g.createTime = Instant.now();
        try { g.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        repos.save(g);
    }

    @Transactional
    public GitHubRepoEntity repoEntityFromMap(Map<String, Object> body) {
        GitHubRepoEntity e = new GitHubRepoEntity();
        if (body.get("id") != null) e.id = Long.valueOf(String.valueOf(body.get("id")));
        if (body.get("stars") instanceof Number n) e.stars = n.intValue();
        if (body.get("sortOrder") instanceof Number n) e.sortOrder = n.intValue();
        if (body.get("repoUrl") != null) e.repoUrl = String.valueOf(body.get("repoUrl"));
        if (body.get("title") != null) e.title = String.valueOf(body.get("title"));
        if (body.get("owner") != null) e.owner = String.valueOf(body.get("owner"));
        if (body.get("repoName") != null) e.repoName = String.valueOf(body.get("repoName"));
        if (body.get("description") != null) e.description = String.valueOf(body.get("description"));
        if (body.get("language") != null) e.language = String.valueOf(body.get("language"));
        if (body.get("tags") != null) e.tags = String.valueOf(body.get("tags"));
        if (body.get("readmeContent") != null) e.readmeContent = String.valueOf(body.get("readmeContent"));
        if (body.get("syncRag") != null) e.syncRag = String.valueOf(body.get("syncRag"));
        if (body.get("remark") != null) e.remark = String.valueOf(body.get("remark"));
        return e;
    }

    public void updateRepo(GitHubRepoEntity g) {
        updateRepo(g, null);
    }

    public void updateRepo(GitHubRepoEntity g, java.util.Set<String> present) {
        if (g.id == null) throw new ServiceException("id 必填");
        GitHubRepoEntity db = getRepo(g.id);
        if (StringUtils.hasText(g.repoUrl)) db.repoUrl = g.repoUrl.trim();
        if (StringUtils.hasText(g.title)) db.title = g.title.trim();
        if (present == null || present.contains("owner")) db.owner = g.owner;
        if (present == null || present.contains("repoName")) db.repoName = g.repoName;
        if (present == null || present.contains("description")) db.description = g.description;
        if (present == null || present.contains("language")) db.language = g.language;
        if (g.stars != null) db.stars = g.stars;
        if (present == null || present.contains("tags")) db.tags = g.tags;
        if (present == null || present.contains("readmeContent")) db.readmeContent = g.readmeContent;
        if (g.syncRag != null && g.syncRag.matches("[01]")) db.syncRag = g.syncRag;
        if (g.sortOrder != null) db.sortOrder = g.sortOrder;
        if (present == null ? g.remark != null : present.contains("remark")) db.remark = g.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        repos.save(db);
    }

    @Transactional
    public void deleteRepos(Long[] ids) {
        if (ids != null) for (Long id : ids) repos.deleteById(id);
    }

    // ---------- 任务待办 ----------

    /** 任务按当前登录人隔离（admin 不强制看全部，与场景语义一致按人归户） */
    public TableDataInfo<TaskEntity> pageTasks(String status, String priority, String keyword,
                                               String scope, int pageNum, int pageSize) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        java.time.LocalDate today = java.time.LocalDate.now();
        Page<TaskEntity> page;
        if ("today".equals(scope)) {
            java.time.Instant dueBefore = today.plusDays(1).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant();
            page = tasks.searchDueBefore(userId, n(status), n(priority), n(keyword), dueBefore, PageRequest.of(pn - 1, ps));
        } else if ("overdue".equals(scope)) {
            java.time.Instant dueBefore = today.atStartOfDay(java.time.ZoneId.systemDefault()).toInstant();
            page = tasks.searchDueBefore(userId, n(status), n(priority), n(keyword), dueBefore, PageRequest.of(pn - 1, ps));
        } else {
            page = tasks.search(userId, n(status), n(priority), n(keyword), false, PageRequest.of(pn - 1, ps));
        }
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public TaskEntity getTask(Long id) {
        TaskEntity t = tasks.findById(id).orElseThrow(() -> new ServiceException("任务不存在"));
        Long userId = SecurityUtils.getLoginUser().getUserId();
        if (t.userId != null && !t.userId.equals(userId)) throw new ServiceException("无权查看该任务");
        return t;
    }

    @Transactional
    public void addTask(TaskEntity t) {
        if (!StringUtils.hasText(t.title)) throw new ServiceException("标题必填");
        if (t.status == null || !StringUtils.hasText(t.status)) t.status = "0";
        if (!"0".equals(t.status) && !"1".equals(t.status) && !"2".equals(t.status)) {
            throw new ServiceException("状态只能是 0、1 或 2");
        }
        if ("2".equals(t.status)) t.completedTime = Instant.now();
        if (t.priority == null || !StringUtils.hasText(t.priority)) t.priority = "1";
        if (t.remindSent == null) t.remindSent = "0";
        t.userId = SecurityUtils.getLoginUser().getUserId();
        t.createTime = Instant.now();
        try { t.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        tasks.save(t);
    }

    @Transactional
    private static Instant parseInstant(Object val) {
        if (val == null || !StringUtils.hasText(String.valueOf(val))) return null;
        String s = String.valueOf(val).trim();
        try {
            return Instant.parse(s);
        } catch (Exception ignored) {
        }
        try {
            return java.time.LocalDateTime.parse(s).atZone(java.time.ZoneId.systemDefault()).toInstant();
        } catch (Exception e) {
            throw new ServiceException("时间格式不正确: " + s);
        }
    }

    public void updateTask(Map<String, Object> body) {
        Object idObj = body.get("id");
        if (idObj == null || !StringUtils.hasText(String.valueOf(idObj))) throw new ServiceException("id 必填");
        TaskEntity db = getTask(Long.valueOf(String.valueOf(idObj)));
        if (body.containsKey("title")) {
            String title = body.get("title") == null ? "" : String.valueOf(body.get("title")).trim();
            if (!StringUtils.hasText(title)) throw new ServiceException("任务标题不能为空");
            db.title = title;
        }
        if (body.containsKey("content")) db.content = body.get("content") == null ? null : String.valueOf(body.get("content"));
        if (body.containsKey("priority") && body.get("priority") != null) {
            String p = String.valueOf(body.get("priority"));
            if (!"0".equals(p) && !"1".equals(p) && !"2".equals(p)) throw new ServiceException("优先级只能是 0、1 或 2");
            db.priority = p;
        }
        if (body.containsKey("status") && body.get("status") != null) {
            String status = String.valueOf(body.get("status"));
            if (!"0".equals(status) && !"1".equals(status) && !"2".equals(status)) {
                throw new ServiceException("状态只能是 0、1 或 2");
            }
            db.status = status;
            db.completedTime = "2".equals(status)
                    ? (db.completedTime != null ? db.completedTime : Instant.now())
                    : null;
        }
        if (body.containsKey("dueTime")) db.dueTime = parseInstant(body.get("dueTime"));
        if (body.containsKey("remindTime")) db.remindTime = parseInstant(body.get("remindTime"));
        if (body.containsKey("dueTime") || body.containsKey("remindTime")) db.remindSent = "0";
        if (body.containsKey("tags")) db.tags = body.get("tags") == null ? "" : String.valueOf(body.get("tags"));
        if (body.containsKey("remark")) db.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        tasks.save(db);
    }

    @Transactional
    public void changeTaskStatus(Long id, String status) {
        if (!"0".equals(status) && !"1".equals(status) && !"2".equals(status)) {
            throw new ServiceException("状态只能是 0、1 或 2");
        }
        TaskEntity db = getTask(id);
        db.status = status;
        if ("2".equals(status)) {
            db.completedTime = Instant.now();
        } else {
            db.completedTime = null;
        }
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        tasks.save(db);
    }

    @Transactional
    public void deleteTasks(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            getTask(id); // 归属校验
            reminders.deleteByTaskId(id); // 同步清理到期提醒，避免提醒列表残留已删任务的记录
            tasks.deleteById(id);
        }
    }

    // ---------- 提醒 ----------

    public List<TaskReminderEntity> listReminders(String readFlag) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        if (StringUtils.hasText(readFlag)) {
            return reminders.findByUserIdAndReadFlagOrderByCreateTimeDesc(userId, readFlag);
        }
        return reminders.findByUserIdOrderByCreateTimeDesc(userId);
    }

    public long unreadReminderCount() {
        return reminders.countByUserIdAndReadFlag(SecurityUtils.getLoginUser().getUserId(), "0");
    }

    @Transactional
    public void markRemindersRead(Long[] ids, boolean all) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        Instant now = Instant.now();
        if (all) {
            for (TaskReminderEntity r : reminders.findByUserIdAndReadFlagOrderByCreateTimeDesc(userId, "0")) {
                r.readFlag = "1";
                r.readTime = now;
                reminders.save(r);
            }
            return;
        }
        if (ids == null) return;
        for (Long id : ids) {
            reminders.findById(id).ifPresent(r -> {
                if (!r.userId.equals(userId)) return;
                r.readFlag = "1";
                r.readTime = now;
                reminders.save(r);
            });
        }
    }

    /**
     * 到期提醒扫描：每分钟一次。到期未推送且任务未完成 → 写提醒记录 + WS 定向推送。
     * loginId 字符串形式与 WsSessionManager 键一致。
     */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void scanDueReminders() {
        List<TaskEntity> due = tasks.findDueReminders(Instant.now());
        for (TaskEntity t : due) {
            if (t.userId == null) continue;
            TaskReminderEntity r = new TaskReminderEntity();
            r.taskId = t.id;
            r.userId = t.userId;
            r.title = "任务提醒：" + t.title;
            r.content = t.dueTime != null ? "到期时间 " + t.dueTime : "";
            r.createTime = Instant.now();
            reminders.save(r);
            noticePush.sendNoticeTo(String.valueOf(t.userId), r.title, "1", r.content, r.id);
            t.remindSent = "1";
            t.updateTime = Instant.now();
            tasks.save(t);
        }
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
