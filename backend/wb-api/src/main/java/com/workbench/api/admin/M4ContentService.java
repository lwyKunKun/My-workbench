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
        if (g.sortOrder == null) g.sortOrder = 0;
        g.createTime = Instant.now();
        try { g.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        repos.save(g);
    }

    @Transactional
    public void updateRepo(GitHubRepoEntity g) {
        if (g.id == null) throw new ServiceException("id 必填");
        GitHubRepoEntity db = getRepo(g.id);
        if (StringUtils.hasText(g.repoUrl)) db.repoUrl = g.repoUrl.trim();
        if (StringUtils.hasText(g.title)) db.title = g.title.trim();
        db.owner = g.owner;
        db.repoName = g.repoName;
        db.description = g.description;
        db.language = g.language;
        if (g.stars != null) db.stars = g.stars;
        db.tags = g.tags;
        if (g.readmeContent != null) db.readmeContent = g.readmeContent;
        if (g.syncRag != null && g.syncRag.matches("[01]")) db.syncRag = g.syncRag;
        if (g.sortOrder != null) db.sortOrder = g.sortOrder;
        db.remark = g.remark;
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
                                               int pageNum, int pageSize) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<TaskEntity> page = tasks.search(userId, n(status), n(priority), n(keyword),
                PageRequest.of(pn - 1, ps));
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
        if (t.priority == null || !StringUtils.hasText(t.priority)) t.priority = "1";
        if (t.remindSent == null) t.remindSent = "0";
        t.userId = SecurityUtils.getLoginUser().getUserId();
        t.createTime = Instant.now();
        try { t.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        tasks.save(t);
    }

    @Transactional
    public void updateTask(TaskEntity t) {
        if (t.id == null) throw new ServiceException("id 必填");
        TaskEntity db = getTask(t.id);
        if (StringUtils.hasText(t.title)) db.title = t.title.trim();
        db.content = t.content;
        if (StringUtils.hasText(t.priority)) db.priority = t.priority;
        db.dueTime = t.dueTime;
        db.remindTime = t.remindTime;
        if (t.remindTime != null) db.remindSent = "0"; // 改提醒时间重置推送标记
        db.tags = t.tags;
        db.remark = t.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        tasks.save(db);
    }

    @Transactional
    public void changeTaskStatus(Long id, String status) {
        if (!"0".equals(status) && !"1".equals(status)) throw new ServiceException("状态只能是 0 或 1");
        TaskEntity db = getTask(id);
        db.status = status;
        if ("1".equals(status)) {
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
        List<TaskEntity> due = tasks.findByStatusAndRemindSentAndRemindTimeLessThanEqual("0", "0", Instant.now());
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
