package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.model.LoginUser;
import com.workbench.infra.sys.SysOperLogEntity;
import jakarta.servlet.http.HttpServletRequest;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.lang.reflect.Method;
import java.time.Instant;

/** 记录带 @Log 的后台写操作。 */
@Aspect
@Component
public class LogAspect {
    private final OperLogService operLogs;

    public LogAspect(OperLogService operLogs) {
        this.operLogs = operLogs;
    }

    @Around("@annotation(com.workbench.common.annotation.Log)")
    public Object around(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.currentTimeMillis();
        SysOperLogEntity log = new SysOperLogEntity();
        Method method = ((MethodSignature) pjp.getSignature()).getMethod();
        Log ann = method.getAnnotation(Log.class);
        log.title = ann != null ? ann.title() : "";
        log.businessType = ann != null ? ann.businessType() : "OTHER";
        log.method = pjp.getSignature().toShortString();
        try {
            LoginUser u = SecurityUtils.getLoginUser();
            log.operName = u.getUsername();
        } catch (Exception e) {
            log.operName = "";
        }
        HttpServletRequest req = currentRequest();
        if (req != null) {
            log.requestMethod = req.getMethod();
            log.operUrl = req.getRequestURI();
            log.operIp = clientIp(req);
            try {
                Object[] args = pjp.getArgs();
                if (args != null && args.length > 0) {
                    String s = String.valueOf(args[0]);
                    s = maskSensitive(s);
                    log.operParam = s.length() > 2000 ? s.substring(0, 2000) : s;
                }
            } catch (Exception ignored) {}
        }
        try {
            Object result = pjp.proceed();
            log.status = "0";
            log.jsonResult = result == null ? "" : maskSensitive(String.valueOf(result));
            if (log.jsonResult.length() > 2000) log.jsonResult = log.jsonResult.substring(0, 2000);
            return result;
        } catch (Throwable ex) {
            log.status = "1";
            log.errorMsg = ex.getMessage() == null ? "" : maskSensitive(ex.getMessage());
            if (log.errorMsg.length() > 2000) log.errorMsg = log.errorMsg.substring(0, 2000);
            throw ex;
        } finally {
            log.costTime = System.currentTimeMillis() - t0;
            log.operTime = Instant.now();
            try { operLogs.recordOper(log); } catch (Exception ignored) {}
        }
    }

    /** 操作日志参数脱敏：Token/密钥/Webhook 地址等敏感键的值统一替换为 ***，支持 Map.toString() 与 JSON 两种格式 */
    private static String maskSensitive(String s) {
        if (s == null || s.isEmpty()) return s;
        return s.replaceAll(
                "(?i)((?<![A-Za-z0-9_])(?:githubToken|webhookSecret|webhookUrl|password|secret|apiKey|access_token|token)(?![A-Za-z0-9_])\"?\\s*[=:]\\s*\"?)([^,}&\\s\"']+)",
                "$1***");
    }

    private static HttpServletRequest currentRequest() {        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        return attrs == null ? null : attrs.getRequest();
    }

    private static String clientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) return xff.split(",")[0].trim();
        return request.getRemoteAddr();
    }
}
