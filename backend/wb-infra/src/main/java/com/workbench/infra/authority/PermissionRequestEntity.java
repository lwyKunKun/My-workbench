package com.workbench.infra.authority;

import com.workbench.domain.authority.PermissionRequest;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "permission_requests")
public class PermissionRequestEntity {

    @Id
    public String id;
    public String sessionId;
    public String sceneId;
    public String toolName;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String argsJson;

    public String relPath;
    public String tier;
    public String reason;
    public String status;
    public Instant decidedAt;
    public Instant createdAt;

    protected PermissionRequestEntity() { /* JPA 需要 */ }

    static PermissionRequestEntity fromDomain(PermissionRequest r) {
        PermissionRequestEntity e = new PermissionRequestEntity();
        e.id = r.id();
        e.sessionId = r.sessionId();
        e.sceneId = r.sceneId();
        e.toolName = r.toolName();
        e.argsJson = r.argsJson();
        e.relPath = r.relPath();
        e.tier = r.tier();
        e.reason = r.reason();
        e.status = r.status();
        e.decidedAt = r.decidedAt();
        e.createdAt = r.createdAt() == null ? Instant.now() : r.createdAt();
        return e;
    }

    PermissionRequest toDomain() {
        return new PermissionRequest(id, sessionId, sceneId, toolName, argsJson,
                relPath, tier, reason, status, decidedAt, createdAt);
    }
}
