package com.workbench.application.actlog;

import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;

import java.util.List;

/** 操作留痕用例：全量落库，展示层负责折叠。 */
public class ActLogService {

    private final ActLogRepository actLogs;

    public ActLogService(ActLogRepository actLogs) {
        this.actLogs = actLogs;
    }

    /** 进入场景（留痕带操作人归属）。 */
    public ActLog enterScene(String sceneId, Long userId, String actor) {
        return actLogs.append(ActLog.of(sceneId, userId, actor, "进入场景", sceneId));
    }

    /** 通用动作记录（前端/AI 后续动作统一走这里）。 */
    public ActLog record(String sceneId, Long userId, String actor, String action, String target) {
        return actLogs.append(ActLog.of(sceneId, userId, actor, action, target));
    }

    /** userId 非 null = 只看自己的（含无主历史数据）；null = 全部（admin）。 */
    public List<ActLog> recent(String sceneId, Long userId, int limit) {
        return actLogs.recent(sceneId, userId, limit);
    }
}
