package com.workbench.infra.authority;

import com.workbench.domain.authority.WriteLog;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "write_logs")
public class WriteLogEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Instant ts;
    public String sceneId;
    public String sessionId;
    public String relPath;
    public String result;
    public Integer bytes;
    public String permissionId;

    protected WriteLogEntity() { /* JPA 需要 */ }

    static WriteLogEntity fromDomain(WriteLog w) {
        WriteLogEntity e = new WriteLogEntity();
        e.ts = w.ts() == null ? Instant.now() : w.ts();
        e.sceneId = w.sceneId();
        e.sessionId = w.sessionId();
        e.relPath = w.relPath();
        e.result = w.result();
        e.bytes = w.bytes();
        e.permissionId = w.permissionId();
        return e;
    }

    WriteLog toDomain() {
        return new WriteLog(id, ts, sceneId, sessionId, relPath, result, bytes, permissionId);
    }
}
