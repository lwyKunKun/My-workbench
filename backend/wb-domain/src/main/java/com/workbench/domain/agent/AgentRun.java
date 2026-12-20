package com.workbench.domain.agent;

import java.time.Instant;

/** 主动型 Agent 一次无头运行的留痕。 */
public record AgentRun(
        Long id,
        String sceneId,
        String trigger,      // manual / schedule / event
        String task,
        String status,       // running / ok / error
        String resultText,
        String sessionId,
        String errorMsg,
        Instant startedAt,
        Instant finishedAt
) {
}
