package com.workbench.api.admin;

import com.workbench.common.core.TableDataInfo;
import com.workbench.infra.sys.SysLogininforEntity;
import com.workbench.infra.sys.SysLogininforJpa;
import com.workbench.infra.sys.SysOperLogEntity;
import com.workbench.infra.sys.SysOperLogJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class OperLogService {
    private final SysOperLogJpa operLogs;
    private final SysLogininforJpa logininfors;

    public OperLogService(SysOperLogJpa operLogs, SysLogininforJpa logininfors) {
        this.operLogs = operLogs;
        this.logininfors = logininfors;
    }

    public void recordOper(SysOperLogEntity e) {
        if (e.operTime == null) e.operTime = Instant.now();
        operLogs.save(e);
    }

    public void recordLogin(String userName, String ip, String status, String msg) {
        SysLogininforEntity e = new SysLogininforEntity();
        e.userName = userName == null ? "" : userName;
        e.ipaddr = ip == null ? "" : ip;
        e.status = status;
        e.msg = msg == null ? "" : msg;
        e.loginTime = Instant.now();
        logininfors.save(e);
    }

    public TableDataInfo<Map<String, Object>> pageOper(String title, String operName, String status, int pageNum, int pageSize) {
        Page<SysOperLogEntity> p = operLogs.search(n(title), n(operName), n(status),
                PageRequest.of(Math.max(pageNum, 1) - 1, clamp(pageSize)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysOperLogEntity o : p.getContent()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("operId", o.operId);
            m.put("title", o.title);
            m.put("businessType", o.businessType);
            m.put("method", o.method);
            m.put("requestMethod", o.requestMethod);
            m.put("operName", o.operName);
            m.put("operUrl", o.operUrl);
            m.put("operIp", o.operIp);
            m.put("operParam", o.operParam);
            m.put("jsonResult", o.jsonResult);
            m.put("status", o.status);
            m.put("errorMsg", o.errorMsg);
            m.put("costTime", o.costTime);
            m.put("operTime", o.operTime);
            rows.add(m);
        }
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    public TableDataInfo<Map<String, Object>> pageLogin(String userName, String status, int pageNum, int pageSize) {
        Page<SysLogininforEntity> p = logininfors.search(n(userName), n(status),
                PageRequest.of(Math.max(pageNum, 1) - 1, clamp(pageSize)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysLogininforEntity o : p.getContent()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("infoId", o.infoId);
            m.put("userName", o.userName);
            m.put("ipaddr", o.ipaddr);
            m.put("browser", o.browser);
            m.put("os", o.os);
            m.put("status", o.status);
            m.put("msg", o.msg);
            m.put("loginTime", o.loginTime);
            rows.add(m);
        }
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    @Transactional
    public void deleteOper(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) operLogs.deleteById(id);
    }

    @Transactional
    public void deleteLogin(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) logininfors.deleteById(id);
    }

    @Transactional
    public void cleanOper() { operLogs.deleteAll(); }

    @Transactional
    public void cleanLogin() { logininfors.deleteAll(); }

    private static String n(String s) { return s == null ? "" : s; }
    private static int clamp(int s) { return Math.min(Math.max(s, 1), 100); }
}
