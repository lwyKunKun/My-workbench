package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.GitHubRepoEntity;
import com.workbench.infra.m4.TaskEntity;
import com.workbench.infra.m4.TaskReminderEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** M4 内容（对齐 personal-work：/github/repo + /task）。 */
@RestController
public class M4ContentController {

    private final M4ContentService content;

    public M4ContentController(M4ContentService content) {
        this.content = content;
    }

    // ---------- GitHub 项目库 ----------

    @GetMapping("/github/repo/list")
    public TableDataInfo<GitHubRepoEntity> repoList(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String language,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return content.pageRepos(keyword, language, pageNum, pageSize);
    }

    @GetMapping("/github/repo/{id:\\d+}")
    public R<GitHubRepoEntity> repoGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(content.getRepo(id));
    }

    @Log(title = "GitHub 项目", businessType = "INSERT")
    @PostMapping("/github/repo")
    public R<GitHubRepoEntity> repoAdd(@RequestBody GitHubRepoEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        content.addRepo(body);
        return R.ok(body);
    }

    @Log(title = "GitHub 项目", businessType = "UPDATE")
    @PutMapping("/github/repo")
    public R<Void> repoEdit(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        if (body.get("id") == null) throw new ServiceException("id 必填");
        GitHubRepoEntity entity = content.repoEntityFromMap(body);
        content.updateRepo(entity, body.keySet());
        return R.ok();
    }

    @Log(title = "GitHub 项目", businessType = "DELETE")
    @DeleteMapping("/github/repo/{ids}")
    public R<Void> repoRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        content.deleteRepos(parseIds(ids));
        return R.ok();
    }

    @Log(title = "GitHub 抓取预览", businessType = "OTHER")
    @PostMapping("/github/repo/fetch-preview")
    public R<Map<String, Object>> fetchRepoPreview(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        String url = body == null || body.get("repoUrl") == null ? "" : String.valueOf(body.get("repoUrl"));
        return R.ok(GitHubRemoteFetcher.preview(url));
    }

    @Log(title = "GitHub 刷新仓库", businessType = "UPDATE")
    @PostMapping("/github/repo/{id:\\d+}/refresh")
    public R<GitHubRepoEntity> refreshRepo(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        GitHubRepoEntity db = content.getRepo(id);
        Map<String, Object> p = GitHubRemoteFetcher.preview(db.repoUrl);
        GitHubRepoEntity patch = new GitHubRepoEntity();
        patch.id = db.id;
        patch.repoUrl = db.repoUrl;
        patch.title = db.title;
        patch.owner = strOr(p.get("owner"), db.owner);
        patch.repoName = strOr(p.get("repoName"), db.repoName);
        patch.description = strOr(p.get("description"), db.description);
        patch.language = strOr(p.get("language"), db.language);
        Object stars = p.get("stars");
        patch.stars = stars instanceof Number n ? n.intValue() : db.stars;
        patch.readmeContent = strOr(p.get("readmeContent"), db.readmeContent);
        patch.tags = db.tags;
        patch.syncRag = db.syncRag;
        patch.sortOrder = db.sortOrder;
        patch.remark = db.remark;
        content.updateRepo(patch);
        return R.ok(content.getRepo(id));
    }

    @Log(title = "GitHub 同步知识库", businessType = "UPDATE")
    @PostMapping("/github/repo/{id:\\d+}/resync")
    public R<Void> resyncRepo(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        content.getRepo(id);
        return R.ok();
    }

    private static String strOr(Object o, String fallback) {
        return o == null || String.valueOf(o).isBlank() ? fallback : String.valueOf(o);
    }

    // ---------- 任务待办 ----------

    @GetMapping("/task/list")
    public TableDataInfo<TaskEntity> taskList(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String scope,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return content.pageTasks(status, priority, keyword, scope, pageNum, pageSize);
    }

    @GetMapping("/task/{id:\\d+}")
    public R<TaskEntity> taskGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(content.getTask(id));
    }

    @Log(title = "任务待办", businessType = "INSERT")
    @PostMapping("/task")
    public R<TaskEntity> taskAdd(@RequestBody TaskEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        content.addTask(body);
        return R.ok(body);
    }

    @Log(title = "任务待办", businessType = "UPDATE")
    @PutMapping("/task")
    public R<Void> taskEdit(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        content.updateTask(body);
        return R.ok();
    }

    @Log(title = "任务待办", businessType = "UPDATE")
    @PutMapping("/task/{id:\\d+}/status")
    public R<Void> taskStatus(@PathVariable Long id, @RequestParam String status) {
        SecurityUtils.getLoginUser();
        content.changeTaskStatus(id, status);
        return R.ok();
    }

    @Log(title = "任务待办", businessType = "DELETE")
    @DeleteMapping("/task/{ids}")
    public R<Void> taskRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        content.deleteTasks(parseIds(ids));
        return R.ok();
    }

    // ---------- 提醒 ----------

    @GetMapping("/task/reminder/list")
    public TableDataInfo<TaskReminderEntity> reminderList(
            @RequestParam(required = false) String readFlag) {
        SecurityUtils.getLoginUser();
        return TableDataInfo.of(content.listReminders(readFlag),
                content.listReminders(readFlag).size());
    }

    @GetMapping("/task/reminder/unread-count")
    public R<Long> reminderUnread() {
        SecurityUtils.getLoginUser();
        return R.ok(content.unreadReminderCount());
    }

    /** 全部已读：body {all:true} 或 {ids:[...]} */
    @Log(title = "任务提醒", businessType = "UPDATE")
    @PutMapping("/task/reminder/read")
    public R<Void> reminderRead(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        boolean all = Boolean.TRUE.equals(body.get("all"));
        Long[] ids = null;
        if (body.get("ids") instanceof List<?> list) {
            ids = list.stream().map(o -> Long.valueOf(String.valueOf(o))).toArray(Long[]::new);
        }
        content.markRemindersRead(ids, all);
        return R.ok();
    }

    private static Long[] parseIds(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toArray(Long[]::new);
    }
}
