package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysJobEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/monitor/job")
public class SysJobController {
    private final JobSchedulerService jobs;

    public SysJobController(JobSchedulerService jobs) {
        this.jobs = jobs;
    }

    @GetMapping("/list")
    public TableDataInfo<Map<String, Object>> list(
            @RequestParam(required = false) String jobName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return jobs.page(jobName, status, pageNum, pageSize);
    }

    @GetMapping("/{jobId}")
    public R<Map<String, Object>> get(@PathVariable Long jobId) {
        SecurityUtils.getLoginUser();
        return R.ok(jobs.detail(jobId));
    }

    @Log(title = "定时任务", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody SysJobEntity body) {
        SecurityUtils.getLoginUser();
        jobs.add(body);
        return R.ok();
    }

    @Log(title = "定时任务", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody SysJobEntity body) {
        SecurityUtils.getLoginUser();
        jobs.update(body);
        return R.ok();
    }

    @Log(title = "定时任务", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        jobs.delete(parse(ids));
        return R.ok();
    }

    @Log(title = "定时任务", businessType = "UPDATE")
    @PutMapping("/changeStatus")
    public R<Void> changeStatus(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        Long id = toLong(body.get("jobId"));
        String status = body.get("status") == null ? null : String.valueOf(body.get("status"));
        if (id == null) throw new ServiceException("jobId 必填");
        jobs.changeStatus(id, status);
        return R.ok();
    }

    @Log(title = "定时任务", businessType = "OTHER")
    @PutMapping("/run")
    public R<Void> run(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        Long id = toLong(body.get("jobId"));
        if (id == null) throw new ServiceException("jobId 必填");
        jobs.runOnce(id);
        return R.ok();
    }

    @GetMapping("/log/list")
    public TableDataInfo<Map<String, Object>> logList(
            @RequestParam(required = false) String jobName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return jobs.pageLogs(jobName, status, pageNum, pageSize);
    }

    @Log(title = "定时任务日志", businessType = "DELETE")
    @DeleteMapping("/log/{ids}")
    public R<Void> logRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        jobs.deleteLogs(parse(ids));
        return R.ok();
    }

    @Log(title = "定时任务日志", businessType = "CLEAN")
    @DeleteMapping("/log/clean")
    public R<Void> logClean() {
        SecurityUtils.getLoginUser();
        jobs.cleanLogs();
        return R.ok();
    }

    private static Long[] parse(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
    }
    private static Long toLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try { return Long.parseLong(String.valueOf(o)); } catch (Exception e) { return null; }
    }
}
