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

    public MonitorLogController(OperLogService logs) { this.logs = logs; }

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
    @DeleteMapping("/operlog/{ids}")
    public R<Void> operRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        logs.deleteOper(parse(ids));
        return R.ok();
    }

    @Log(title = "操作日志", businessType = "CLEAN")
    @DeleteMapping("/operlog/clean")
    public R<Void> operClean() {
        SecurityUtils.getLoginUser();
        logs.cleanOper();
        return R.ok();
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
    public R<Void> loginClean() {
        SecurityUtils.getLoginUser();
        logs.cleanLogin();
        return R.ok();
    }

    private static Long[] parse(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
    }
}
