package com.workbench.application.dispatch;

import com.workbench.domain.dispatch.DispatchOrder;
import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.stereotype.Service;

import java.lang.management.ManagementFactory;
import java.lang.management.OperatingSystemMXBean;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * 派单闭环：发起 → 状态 → 回执。
 * 负载闸（旧 loadgate 规矩的简版）：系统 CPU 或内存 ≥90% 时禁止新派单——
 * 机主原话「不然电脑卡爆了」；口径与阈值偏保守，够了。
 */
@Service
public class DispatchService {

    private final DispatchRepository orders;
    private final SceneRepository scenes;

    public DispatchService(DispatchRepository orders, SceneRepository scenes) {
        this.orders = orders;
        this.scenes = scenes;
    }

    /** 负载判定（总览/驾驶舱用）：ok 可派 / warn 吃紧 / stop 满。 */
    public record GateVerdict(String verdict, double cpu, double mem, String message) {
        public String text() {
            return "CPU " + pct(cpu) + " · 内存 " + pct(mem);
        }
    }

    public GateVerdict gateVerdict() {
        OperatingSystemMXBean os = ManagementFactory.getOperatingSystemMXBean();
        double cpu = os.getSystemLoadAverage() / Math.max(os.getAvailableProcessors(), 1);
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) {
            cpu = Math.max(cpu, sun.getCpuLoad());
        }
        double memUsed = memUsedRatio(os);
        if (cpu >= 0.95 || memUsed >= 0.95) {
            return new GateVerdict("stop", cpu, memUsed,
                    "机器满了（CPU " + pct(cpu) + " / 内存 " + pct(memUsed) + "）");
        }
        if (cpu >= 0.9 || memUsed >= 0.9) {
            return new GateVerdict("warn", cpu, memUsed,
                    "负载吃紧（CPU " + pct(cpu) + " / 内存 " + pct(memUsed) + "），暂停派活");
        }
        return new GateVerdict("ok", cpu, memUsed, "负载正常 · 可以派活");
    }

    /** 负载闸：返回拒绝原因，null=可派。 */
    public String loadGate() {
        GateVerdict g = gateVerdict();
        if (!"ok".equals(g.verdict())) {
            return "⛔ 负载闸：" + g.message() + "，任一 ≥90% 不派单（机主规矩：防止电脑卡爆）";
        }
        return null;
    }

    /**
     * 内存占用口径——macOS 上 getFreeMemorySize() 只算 free pages，
     * 把 inactive/purgeable/speculative（可回收）全漏掉 ⇒ 永远虚高
     * （旧系统 loadgate.mjs 踩过的坑）。darwin 用 vm_stat 按可回收后口径算。
     */
    private double memUsedRatio(OperatingSystemMXBean os) {
        if (!(os instanceof com.sun.management.OperatingSystemMXBean sun)) {
            return 0;
        }
        long total = sun.getTotalMemorySize();
        if (total <= 0) return 0;
        long available = sun.getFreeMemorySize();
        if (System.getProperty("os.name").toLowerCase().contains("mac")) {
            try {
                Process p = new ProcessBuilder("vm_stat").redirectErrorStream(true).start();
                String out = new String(p.getInputStream().readAllBytes());
                p.waitFor();
                java.util.regex.Matcher ps = java.util.regex.Pattern
                        .compile("page size of (\\d+) bytes").matcher(out);
                long pageSize = ps.find() ? Long.parseLong(ps.group(1)) : 16384;
                long recoverable = 0;
                for (String key : new String[]{"Pages free", "Pages inactive",
                        "Pages purgeable", "Pages speculative"}) {
                    java.util.regex.Matcher m = java.util.regex.Pattern
                            .compile("^" + key + ":\\s+(\\d+)", java.util.regex.Pattern.MULTILINE)
                            .matcher(out);
                    if (m.find()) recoverable += Long.parseLong(m.group(1));
                }
                if (recoverable > 0) {
                    available = recoverable * pageSize;
                }
            } catch (Exception e) {
                // vm_stat 不可用 → 退回保守口径（可能虚高，闸门宁紧勿松）
            }
        }
        return (double) (total - available) / total;
    }

    public DispatchOrder create(String fromScene, String toScene, String topic,
                                String body, String kind) {
        scenes.findById(toScene)
                .orElseThrow(() -> new NoSuchElementException("目标场景不存在: " + toScene));
        String gate = loadGate();
        if (gate != null) {
            throw new IllegalStateException(gate);
        }
        String hash = Integer.toHexString(UUID.randomUUID().hashCode() & 0xfffffff);
        return orders.save(new DispatchOrder(hash, topic, fromScene, toScene,
                kind == null || kind.isBlank() ? "派单" : kind,
                body, "open", null, null, null, Instant.now()));
    }

    /** 回执（收到单的人/agent 写结论与落盘路径）。 */
    public DispatchOrder ack(String hash, String conclusion, String path) {
        DispatchOrder o = orders.findById(hash)
                .orElseThrow(() -> new NoSuchElementException("派单不存在: " + hash));
        if ("acked".equals(o.status())) {
            throw new IllegalStateException("该单已回执（" + o.ackedAt() + "）");
        }
        return orders.save(new DispatchOrder(o.hash(), o.topic(), o.fromScene(), o.toScene(),
                o.kind(), o.body(), "acked", conclusion, path, Instant.now(), o.createdAt()));
    }

    public List<DispatchOrder> list(String sceneId, int limit) {
        return orders.list(sceneId, limit);
    }

    private static String pct(double v) {
        return Math.round(v * 100) + "%";
    }
}
