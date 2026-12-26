package com.workbench.api.admin;

import com.workbench.common.core.R;
import oshi.SystemInfo;
import oshi.hardware.CentralProcessor;
import oshi.hardware.CentralProcessor.TickType;
import oshi.hardware.HardwareAbstractionLayer;
import oshi.software.os.OSFileStore;
import oshi.software.os.OperatingSystem;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.management.ManagementFactory;
import java.time.Duration;
import java.util.*;

/** 服务监控：CPU/内存/JVM/磁盘。 */
@RestController
@RequestMapping("/monitor/server")
public class MonitorServerController {

    @GetMapping
    public R<Map<String, Object>> info() throws InterruptedException {
        SecurityUtils.getLoginUser();
        SystemInfo si = new SystemInfo();
        HardwareAbstractionLayer hal = si.getHardware();
        OperatingSystem os = si.getOperatingSystem();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("cpu", cpu(hal.getProcessor()));
        data.put("mem", mem(hal));
        data.put("jvm", jvm());
        data.put("sys", sys(os));
        data.put("files", files(os));
        return R.ok(data);
    }

    private Map<String, Object> cpu(CentralProcessor p) throws InterruptedException {
        long[] prev = p.getSystemCpuLoadTicks();
        Thread.sleep(400);
        double busy = p.getSystemCpuLoadBetweenTicks(prev);
        long[] ticks = p.getSystemCpuLoadTicks();
        long total = 0;
        for (long t : ticks) total += t;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cpuNum", p.getLogicalProcessorCount());
        m.put("total", round(busy * 100));
        m.put("sys", round(pct(ticks[TickType.SYSTEM.getIndex()], total)));
        m.put("used", round(pct(ticks[TickType.USER.getIndex()], total)));
        m.put("wait", round(pct(ticks[TickType.IOWAIT.getIndex()], total)));
        m.put("free", round(pct(ticks[TickType.IDLE.getIndex()], total)));
        return m;
    }

    private Map<String, Object> mem(HardwareAbstractionLayer hal) {
        long total = hal.getMemory().getTotal();
        long avail = hal.getMemory().getAvailable();
        long used = total - avail;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("total", fmtSize(total));
        m.put("used", fmtSize(used));
        m.put("free", fmtSize(avail));
        m.put("usageRate", round(used * 100.0 / total));
        return m;
    }

    private Map<String, Object> jvm() {
        var rt = Runtime.getRuntime();
        long total = rt.totalMemory();
        long free = rt.freeMemory();
        long max = rt.maxMemory();
        long used = total - free;
        var mx = ManagementFactory.getRuntimeMXBean();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("total", fmtSize(total));
        m.put("used", fmtSize(used));
        m.put("free", fmtSize(free));
        m.put("max", fmtSize(max));
        m.put("usageRate", round(used * 100.0 / total));
        m.put("name", System.getProperty("java.vm.name"));
        m.put("version", System.getProperty("java.version"));
        m.put("home", System.getProperty("java.home"));
        m.put("startTime", mx.getStartTime());
        m.put("runTime", formatDuration(Duration.ofMillis(mx.getUptime())));
        m.put("javaVersion", System.getProperty("java.version"));
        m.put("javaHome", System.getProperty("java.home"));
        m.put("runDuration", formatDuration(Duration.ofMillis(mx.getUptime())));
        m.put("inputArgs", String.join(" ", mx.getInputArguments()));
        return m;
    }

    private Map<String, Object> sys(OperatingSystem os) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("osName", os.toString());
        m.put("osArch", System.getProperty("os.arch"));
        m.put("userDir", System.getProperty("user.dir"));
        m.put("computerName", os.getNetworkParams().getHostName());
        try {
            m.put("computerIp", java.net.InetAddress.getLocalHost().getHostAddress());
        } catch (Exception e) {
            m.put("computerIp", "unknown");
        }
        return m;
    }

    private List<Map<String, Object>> files(OperatingSystem os) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (OSFileStore fs : os.getFileSystem().getFileStores()) {
            long total = fs.getTotalSpace();
            long free = fs.getUsableSpace();
            long used = total - free;
            if (total <= 0) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("dirName", fs.getMount());
            m.put("sysTypeName", fs.getType());
            m.put("typeName", fs.getName());
            m.put("total", fmtSize(total));
            m.put("free", fmtSize(free));
            m.put("used", fmtSize(used));
            m.put("usage", round(used * 100.0 / total));
            m.put("usageRate", round(used * 100.0 / total));
            list.add(m);
        }
        return list;
    }

    private static double pct(long part, long total) {
        return total == 0 ? 0 : part * 100.0 / total;
    }
    private static double round(double v) { return Math.round(v * 100.0) / 100.0; }
    private static double gb(long b) { return round(b / 1024.0 / 1024.0 / 1024.0); }
    private static double mb(long b) { return round(b / 1024.0 / 1024.0); }
    private static String fmtSize(long b) {
        double kb = b / 1024.0;
        if (kb < 1024) return round(kb) + " KB";
        double m = kb / 1024.0;
        if (m < 1024) return round(m) + " MB";
        return round(m / 1024.0) + " GB";
    }
    private static String formatDuration(Duration d) {
        long s = d.getSeconds();
        return (s / 86400) + "天" + ((s % 86400) / 3600) + "小时" + ((s % 3600) / 60) + "分钟";
    }
}
