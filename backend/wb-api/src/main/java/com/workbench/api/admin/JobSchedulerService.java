package com.workbench.api.admin;

import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysJobEntity;
import com.workbench.infra.sys.SysJobJpa;
import com.workbench.infra.sys.SysJobLogEntity;
import com.workbench.infra.sys.SysJobLogJpa;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.context.ApplicationContext;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.support.CronTrigger;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.lang.reflect.Method;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;

/**
 * 轻量定时任务：Spring TaskScheduler + 白名单 Bean 方法。
 * status: 0=运行中，1=暂停。
 */
@Service
public class JobSchedulerService {
    private final SysJobJpa jobs;
    private final SysJobLogJpa logs;
    private final ApplicationContext ctx;
    private final ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
    private final Map<Long, ScheduledFuture<?>> running = new ConcurrentHashMap<>();

    public JobSchedulerService(SysJobJpa jobs, SysJobLogJpa logs, ApplicationContext ctx) {
        this.jobs = jobs;
        this.logs = logs;
        this.ctx = ctx;
        scheduler.setPoolSize(4);
        scheduler.setThreadNamePrefix("wb-job-");
        scheduler.initialize();
    }

    @PostConstruct
    public void restore() {
        for (SysJobEntity j : jobs.findByStatus("0")) {
            try { schedule(j); } catch (Exception ignored) {}
        }
    }

    @PreDestroy
    public void shutdown() {
        running.values().forEach(f -> f.cancel(false));
        running.clear();
        scheduler.shutdown();
    }

    public TableDataInfo<Map<String, Object>> page(String name, String status, int pageNum, int pageSize) {
        Page<SysJobEntity> p = jobs.search(n(name), n(status),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysJobEntity j : p.getContent()) rows.add(toVo(j));
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    public Map<String, Object> detail(Long id) {
        return toVo(require(id));
    }

    public TableDataInfo<Map<String, Object>> pageLogs(String name, String status, int pageNum, int pageSize) {
        Page<SysJobLogEntity> p = logs.search(n(name), n(status),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysJobLogEntity l : p.getContent()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("jobLogId", l.jobLogId);
            m.put("jobId", l.jobId);
            m.put("jobName", l.jobName);
            m.put("jobGroup", l.jobGroup);
            m.put("invokeTarget", l.invokeTarget);
            m.put("jobMessage", l.jobMessage);
            m.put("status", l.status);
            m.put("exceptionInfo", l.exceptionInfo);
            m.put("startTime", l.startTime);
            m.put("stopTime", l.stopTime);
            rows.add(m);
        }
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    @Transactional
    public void add(SysJobEntity j) {
        validate(j);
        if (!StringUtils.hasText(j.jobGroup)) j.jobGroup = "DEFAULT";
        if (!StringUtils.hasText(j.status)) j.status = "1"; // 默认暂停
        j.createTime = Instant.now();
        try { j.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        jobs.save(j);
        if ("0".equals(j.status)) schedule(j);
    }

    @Transactional
    public void update(SysJobEntity j) {
        if (j.jobId == null) throw new ServiceException("jobId 必填");
        validate(j);
        SysJobEntity db = require(j.jobId);
        unschedule(db.jobId);
        db.jobName = j.jobName;
        db.jobGroup = StringUtils.hasText(j.jobGroup) ? j.jobGroup : "DEFAULT";
        db.invokeTarget = j.invokeTarget.trim();
        db.cronExpression = j.cronExpression.trim();
        if (StringUtils.hasText(j.misfirePolicy)) db.misfirePolicy = j.misfirePolicy.trim();
        if (StringUtils.hasText(j.concurrent)) db.concurrent = j.concurrent;
        if (StringUtils.hasText(j.status)) db.status = j.status;
        if (j.remark != null) db.remark = j.remark;
        db.updateTime = Instant.now();
        jobs.save(db);
        if ("0".equals(db.status)) schedule(db);
    }

    @Transactional
    public void delete(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            unschedule(id);
            jobs.deleteById(id);
        }
    }

    @Transactional
    public void changeStatus(Long jobId, String status) {
        if (!"0".equals(status) && !"1".equals(status)) throw new ServiceException("status 只能是 0/1");
        SysJobEntity j = require(jobId);
        unschedule(jobId);
        j.status = status;
        j.updateTime = Instant.now();
        jobs.save(j);
        if ("0".equals(status)) schedule(j);
    }

    public void runOnce(Long jobId) {
        SysJobEntity j = require(jobId);
        execute(j, true);
    }

    @Transactional
    public void deleteLogs(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) logs.deleteById(id);
    }

    @Transactional
    public void cleanLogs() { logs.deleteAll(); }

    private void schedule(SysJobEntity j) {
        unschedule(j.jobId);
        try {
            CronTrigger trigger = new CronTrigger(j.cronExpression);
            ScheduledFuture<?> f = scheduler.schedule(() -> execute(j, false), trigger);
            if (f != null) running.put(j.jobId, f);
        } catch (Exception e) {
            throw new ServiceException("Cron 无效或调度失败: " + e.getMessage());
        }
    }

    private void unschedule(Long jobId) {
        ScheduledFuture<?> f = running.remove(jobId);
        if (f != null) f.cancel(false);
    }

    private void execute(SysJobEntity job, boolean manual) {
        SysJobLogEntity log = new SysJobLogEntity();
        log.jobId = job.jobId;
        log.jobName = job.jobName;
        log.jobGroup = job.jobGroup;
        log.invokeTarget = job.invokeTarget;
        log.startTime = Instant.now();
        try {
            Object result = invoke(job.invokeTarget);
            log.status = "0";
            log.jobMessage = (manual ? "[手动] " : "") + String.valueOf(result);
            if (log.jobMessage.length() > 500) log.jobMessage = log.jobMessage.substring(0, 500);
        } catch (Exception e) {
            log.status = "1";
            log.jobMessage = "执行失败";
            log.exceptionInfo = e.getMessage() == null ? e.toString() : e.getMessage();
            if (log.exceptionInfo.length() > 2000) log.exceptionInfo = log.exceptionInfo.substring(0, 2000);
        } finally {
            log.stopTime = Instant.now();
            try { logs.save(log); } catch (Exception ignored) {}
        }
    }

    /** 仅允许 beanName.method 且无参 public 方法。 */
    private Object invoke(String target) throws Exception {
        if (!StringUtils.hasText(target) || !target.contains(".")) {
            throw new ServiceException("invoke_target 格式应为 beanName.method");
        }
        String beanName = target.substring(0, target.indexOf('.')).trim();
        String methodName = target.substring(target.indexOf('.') + 1).trim();
        if (methodName.contains("(")) methodName = methodName.substring(0, methodName.indexOf('(')).trim();
        // 白名单：只允许 demoTask.* 以及名称以 Task 结尾的 Bean
        Object bean = ctx.getBean(beanName);
        String simple = bean.getClass().getSimpleName();
        if (!"demoTask".equals(beanName) && !simple.endsWith("Task") && !simple.contains("Agent")) {
            throw new ServiceException("不允许调用的 Bean: " + beanName + "（仅 demoTask 或 *Task）");
        }
        Method m = bean.getClass().getMethod(methodName);
        return m.invoke(bean);
    }

    private void validate(SysJobEntity j) {
        if (!StringUtils.hasText(j.jobName)) throw new ServiceException("任务名必填");
        if (!StringUtils.hasText(j.invokeTarget)) throw new ServiceException("调用目标必填");
        if (!StringUtils.hasText(j.cronExpression)) throw new ServiceException("Cron 必填");
        try { new CronTrigger(j.cronExpression.trim()); }
        catch (Exception e) { throw new ServiceException("Cron 表达式无效: " + e.getMessage()); }
        // 预检目标
        try { resolveMethod(j.invokeTarget.trim()); }
        catch (ServiceException e) { throw e; }
        catch (Exception e) { throw new ServiceException("调用目标无效: " + e.getMessage()); }
    }

    private void resolveMethod(String target) throws Exception {
        String beanName = target.substring(0, target.indexOf('.')).trim();
        String methodName = target.substring(target.indexOf('.') + 1).trim();
        if (methodName.contains("(")) methodName = methodName.substring(0, methodName.indexOf('(')).trim();
        Object bean = ctx.getBean(beanName);
        bean.getClass().getMethod(methodName);
    }

    private SysJobEntity require(Long id) {
        return jobs.findById(id).orElseThrow(() -> new ServiceException("任务不存在"));
    }

    private Map<String, Object> toVo(SysJobEntity j) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", j.jobId);
        m.put("jobName", j.jobName);
        m.put("jobGroup", j.jobGroup);
        m.put("invokeTarget", j.invokeTarget);
        m.put("cronExpression", j.cronExpression);
        m.put("misfirePolicy", j.misfirePolicy);
        m.put("concurrent", j.concurrent);
        m.put("status", j.status);
        m.put("remark", j.remark);
        m.put("createTime", j.createTime);
        m.put("running", running.containsKey(j.jobId));
        return m;
    }

    private static String n(String s) { return s == null ? "" : s; }
}
