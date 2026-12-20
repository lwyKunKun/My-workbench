package com.workbench.domain.agent;

import java.util.List;
import java.util.Optional;

public interface AgentRunRepository {

    AgentRun save(AgentRun run);

    Optional<AgentRun> findById(Long id);

    /** 最近运行（可选按场景过滤）。 */
    List<AgentRun> recent(String sceneId, int limit);
}
