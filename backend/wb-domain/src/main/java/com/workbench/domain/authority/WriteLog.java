package com.workbench.domain.authority;

import java.time.Instant;

/** 写痕：每一次真实写入（或被拒）都留一条。 */
public record WriteLog(
        Long id,
        Instant ts,
        String sceneId,
        String sessionId,
        String relPath,
        String result,        // ok / denied
        Integer bytes,
        String permissionId
) {
    public static WriteLog ok(String sceneId, String sessionId, String relPath,
                              int bytes, String permissionId) {
        return new WriteLog(null, Instant.now(), sceneId, sessionId, relPath, "ok", bytes, permissionId);
    }
}
