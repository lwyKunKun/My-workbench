package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/monitor")
public class MonitorLogController {
    private final OperLogService logs;
    private final OssFileService oss;

    public MonitorLogController(OperLogService logs, OssFileService oss) {
        this.logs = logs;
        this.oss = oss;
    }

    private static String timestamp() {
        return java.time.ZonedDateTime.now()
                .format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss"));
    }

    @GetMapping("/operlog/list")
    public TableDataInfo<Map<String, Object>> operList(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String operName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return logs.pageOper(title, operName, status, pageNum, pageSize);
    }

    @Log(title = "操作日志", businessType = "DELETE")
    @GetMapping("/operlog/{operId:\\d+}")
    public R<Map<String, Object>> operDetail(@PathVariable Long operId) {
        SecurityUtils.getLoginUser();
        return R.ok(logs.operDetail(operId));
    }

    @DeleteMapping("/operlog/{ids}")
    public R<Void> operRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        logs.deleteOper(parse(ids));
        return R.ok();
    }

    @Log(title = "操作日志", businessType = "CLEAN")
    @DeleteMapping("/operlog/clean")
    public R<String> operClean() {
        SecurityUtils.getLoginUser();
        // 清空前自动归档 CSV 到对象存储
        String name = "oper-log-" + timestamp() + ".csv";
        oss.storeBytes(name, logs.exportOperCsv());
        logs.cleanOper();
        return R.ok("已备份为 " + name + " 并清空");
    }

    @GetMapping("/logininfor/list")
    public TableDataInfo<Map<String, Object>> loginList(
            @RequestParam(required = false) String userName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return logs.pageLogin(userName, status, pageNum, pageSize);
    }

    @Log(title = "登录日志", businessType = "DELETE")
    @DeleteMapping("/logininfor/{ids}")
    public R<Void> loginRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        logs.deleteLogin(parse(ids));
        return R.ok();
    }

    @Log(title = "登录日志", businessType = "CLEAN")
    @DeleteMapping("/logininfor/clean")
    public R<String> loginClean() {
        SecurityUtils.getLoginUser();
        // 清空前自动归档 CSV 到对象存储
        String name = "login-log-" + timestamp() + ".csv";
        oss.storeBytes(name, logs.exportLoginCsv());
        logs.cleanLogin();
        return R.ok("已备份为 " + name + " 并清空");
    }

    private static Long[] parse(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
    }
}
