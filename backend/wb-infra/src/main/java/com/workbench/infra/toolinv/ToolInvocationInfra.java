package com.workbench.infra.toolinv;

import com.workbench.domain.toolinv.ToolInvocation;
import com.workbench.domain.toolinv.ToolInvocationRepository;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "tool_invocations")
class ToolInvocationEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String sessionId;
    public Long messageId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String argsJson;

    public String toolName;
    public String resultText;
    public String status;
    public long elapsedMs;
    public Instant createdAt;

    protected ToolInvocationEntity() { /* JPA 需要 */ }

    static ToolInvocationEntity fromDomain(ToolInvocation t) {
        ToolInvocationEntity e = new ToolInvocationEntity();
        e.sessionId = t.sessionId();
        e.messageId = t.messageId();
        e.toolName = t.toolName();
        e.argsJson = t.argsJson();
        e.resultText = t.resultText();
        e.status = t.status();
        e.elapsedMs = t.elapsedMs();
        e.createdAt = t.createdAt() == null ? Instant.now() : t.createdAt();
        return e;
    }

    ToolInvocation toDomain() {
        return new ToolInvocation(id, sessionId, messageId, toolName, argsJson,
                resultText, status, elapsedMs, createdAt);
    }
}

@Repository
interface ToolInvocationJpaRepository extends JpaRepository<ToolInvocationEntity, Long> {

    @Query("select t from ToolInvocationEntity t where t.sessionId = :sessionId order by t.id desc")
    List<ToolInvocationEntity> findBySession(@Param("sessionId") String sessionId, Pageable pageable);
}

@Component
class ToolInvocationRepositoryAdapter implements ToolInvocationRepository {

    private final ToolInvocationJpaRepository jpa;

    ToolInvocationRepositoryAdapter(ToolInvocationJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public ToolInvocation append(ToolInvocation inv) {
        return jpa.save(ToolInvocationEntity.fromDomain(inv)).toDomain();
    }

    @Override
    public List<ToolInvocation> findBySession(String sessionId, int limit) {
        return jpa.findBySession(sessionId, Pageable.ofSize(Math.min(Math.max(limit, 1), 500)))
                .stream().map(ToolInvocationEntity::toDomain).toList();
    }
}
