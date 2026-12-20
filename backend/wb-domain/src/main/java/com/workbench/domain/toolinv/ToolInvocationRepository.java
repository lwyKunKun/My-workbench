package com.workbench.domain.toolinv;

import java.util.List;

public interface ToolInvocationRepository {

    ToolInvocation append(ToolInvocation inv);

    /** 会话的工具调用记录（时间倒序）。 */
    List<ToolInvocation> findBySession(String sessionId, int limit);
}
