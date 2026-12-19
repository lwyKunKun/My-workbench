package com.workbench.domain.actlog;

import java.time.Instant;
import java.util.List;

/** 操作留痕仓储端口。userId 非 null = 只看该用户的；null = 全部（admin）。 */
public interface ActLogRepository {

    ActLog append(ActLog entry);

    List<ActLog> recent(String sceneId, Long userId, int limit);

    List<ActLog> since(String sceneId, Long userId, Instant from, int limit);
}
