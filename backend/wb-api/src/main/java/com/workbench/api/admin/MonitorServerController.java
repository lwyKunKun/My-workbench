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
        // 各分项按同一 400ms 采样窗口的 tick 增量计算，避免把开机以来累计均值当成实时占用展示
        long[] delta = new long[ticks.length];
        long deltaTotal = 0;
        for (int i = 0; i < ticks.length; i++) {
            delta[i] = Math.max(0L, ticks[i] - prev[i]);
            deltaTotal += delta[i];
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cpuNum", p.getLogicalProcessorCount());
        m.put("total", round(busy * 100));
        m.put("sys", round(pct(delta[TickType.SYSTEM.getIndex()], deltaTotal)));
        m.put("used", round(pct(delta[TickType.USER.getIndex()], deltaTotal)));
        m.put("wait", round(pct(delta[TickType.IOWAIT.getIndex()], deltaTotal)));
        m.put("free", round(pct(delta[TickType.IDLE.getIndex()], deltaTotal)));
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
        m.put("maxFree", fmtSize(Math.max(0L, max - used)));
        // 堆使用率以最大堆为分母：JVM 会先把已分配堆用满再 GC/扩容，used/total 长期偏高无参考价值
        m.put("usageRate", max > 0 ? round(used * 100.0 / max) : 0);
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
        Set<Long> seenTotal = new HashSet<>();
        Set<String> pseudoTypes = Set.of(
                "tmpfs", "devtmpfs", "proc", "sysfs", "devpts", "cgroup", "cgroup2", "mqueue", "securityfs", "fusectl");
        for (OSFileStore fs : os.getFileSystem().getFileStores()) {
            long total = fs.getTotalSpace();
            if (total <= 0) continue;
            if (pseudoTypes.contains(fs.getType())) continue;
            // 容器内大量挂载点（如 /、/app/stock-data、/etc/resolv.conf）共享同一块底层盘，
            // 按底层盘总容量去重，避免同一磁盘百分比重复出现
            if (!seenTotal.add(total)) continue;
            long free = fs.getUsableSpace();
            long used = total - free;
            String mount = fs.getMount();
            boolean macMount = mount.startsWith("/Users") || "fakeowner".equals(fs.getType());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("dirName", mount);
            m.put("scope", macMount ? "mac" : "container");
            m.put("fsDesc", macMount ? "目录挂载 (bind mount)" : fs.getType());
            m.put("sysTypeName", fs.getType());
            m.put("typeName", fs.getName());
            m.put("total", fmtSize(total));
            m.put("free", fmtSize(free));
            m.put("used", fmtSize(used));
            m.put("usage", round(used * 100.0 / total));
            m.put("usageRate", round(used * 100.0 / total));
            list.add(m);
        }
        // 容器自身磁盘排在前面，Mac 挂载目录排在后面，保证首页 files[0] 取到容器盘
        list.sort(Comparator.comparing(m -> "mac".equals(m.get("scope")) ? 1 : 0));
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
