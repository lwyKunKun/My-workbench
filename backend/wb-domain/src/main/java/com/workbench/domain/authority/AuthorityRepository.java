package com.workbench.domain.authority;

import java.util.List;
import java.util.Optional;

public interface AuthorityRepository {

    PermissionRequest save(PermissionRequest request);

    Optional<PermissionRequest> findById(String id);

    List<PermissionRequest> findPending(String sessionId);

    PermissionRequest updateStatus(String id, String status);

    WriteLog appendWriteLog(WriteLog log);

    List<WriteLog> recentWriteLogs(String sceneId, int limit);
}
