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
            rows.add(toOperMap(o));
        }
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    public Map<String, Object> operDetail(Long operId) {
        SysOperLogEntity o = operLogs.findById(operId)
                .orElseThrow(() -> new com.workbench.common.exception.ServiceException("操作日志不存在"));
        return toOperMap(o);
    }

    private static Map<String, Object> toOperMap(SysOperLogEntity o) {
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
        return m;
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

    // ---------- 清空前的 CSV 归档 ----------

    /**
     * 清空操作日志前导出 CSV（UTF-8 BOM，Excel 直开不乱码），返回文件字节。
     * 任何一行失败不影响整体（字段级转义：逗号/引号/换行包裹）。
     */
    public byte[] exportOperCsv() {
        List<SysOperLogEntity> all = operLogs.findAll();
        StringBuilder sb = csvHeader("操作ID", "模块标题", "业务类型", "方法", "请求方式", "操作者",
                "URL", "IP", "请求参数", "返回结果", "状态", "错误信息", "耗时ms", "操作时间");
        for (SysOperLogEntity e : all) {
            csvRow(sb,
                    String.valueOf(e.operId), e.title, e.businessType, e.method, e.requestMethod,
                    e.operName, e.operUrl, e.operIp, n(e.operParam), n(e.jsonResult),
                    "1".equals(e.status) ? "失败" : "成功", n(e.errorMsg),
                    String.valueOf(e.costTime), fmt(e.operTime));
        }
        return csvBytes(sb);
    }

    public byte[] exportLoginCsv() {
        List<SysLogininforEntity> all = logininfors.findAll();
        StringBuilder sb = csvHeader("登录ID", "账号", "IP", "浏览器", "操作系统", "状态", "消息", "登录时间");
        for (SysLogininforEntity e : all) {
            csvRow(sb,
                    String.valueOf(e.infoId), e.userName, e.ipaddr, e.browser, e.os,
                    "1".equals(e.status) ? "失败" : "成功", n(e.msg), fmt(e.loginTime));
        }
        return csvBytes(sb);
    }

    private static StringBuilder csvHeader(String... cols) {
        StringBuilder sb = new StringBuilder("\uFEFF"); // UTF-8 BOM
        csvRow(sb, cols);
        return sb;
    }

    private static void csvRow(StringBuilder sb, String... vals) {
        for (int i = 0; i < vals.length; i++) {
            if (i > 0) sb.append(',');
            String v = vals[i] == null ? "" : vals[i];
            if (v.contains(",") || v.contains("\"") || v.contains("\n") || v.contains("\r")) {
                sb.append('"').append(v.replace("\"", "\"\"")).append('"');
            } else {
                sb.append(v);
            }
        }
        sb.append('\n');
    }

    private static byte[] csvBytes(StringBuilder sb) {
        return sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }

    private static String fmt(Instant t) {
        if (t == null) return "";
        return java.time.ZonedDateTime.ofInstant(t, java.time.ZoneId.systemDefault())
                .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
    }

    private static String n(String s) { return s == null ? "" : s; }
    private static int clamp(int s) { return Math.min(Math.max(s, 1), 100); }
}
