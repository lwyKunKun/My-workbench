package com.workbench.application.dashboard;

import com.workbench.application.authority.AuthorityService;
import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;
import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.idea.IdeaRepository;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 仪表盘：全局运行状态一屏汇总。 */
@Service
public class DashboardService {

    private final SceneRepository scenes;
    private final ActLogRepository actLogs;
    private final AuthorityService authority;
    private final DispatchRepository dispatches;
    private final IdeaRepository ideas;

    public DashboardService(SceneRepository scenes, ActLogRepository actLogs,
                            AuthorityService authority, DispatchRepository dispatches,
                            IdeaRepository ideas) {
        this.scenes = scenes;
        this.actLogs = actLogs;
        this.authority = authority;
        this.dispatches = dispatches;
        this.ideas = ideas;
    }

    public Map<String, Object> stats() {
        Instant todayStart = LocalDate.now().atStartOfDay(ZoneId.of("Asia/Shanghai")).toInstant();
        List<ActLog> recent = actLogs.recent(null, null, 5000);
        long todayActs = recent.stream().filter(a -> a.ts().isAfter(todayStart)).count();

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("scenes", scenes.findAll().size());
        m.put("actLogsTotal", recent.size());
        m.put("actLogsToday", todayActs);
        m.put("pendingPermissions", authority.pendingFor(null).size());
        m.put("openDispatches", dispatches.list(null, 200).stream()
                .filter(o -> "open".equals(o.status())).count());
        m.put("openIdeas", (int) ideas.filter(null, null, null).stream().filter(i -> "新想法".equals(i.status()) || "跟进中".equals(i.status())).count());
        m.put("writesToday", authority.recentWrites(null, 200).stream()
                .filter(w -> w.ts().isAfter(todayStart)).count());
        return m;
    }
}
