package com.workbench.infra.agent;

import com.workbench.domain.agent.AgentRun;
import com.workbench.domain.agent.AgentRunRepository;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Entity
@Table(name = "agent_runs")
class AgentRunEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String sceneId;
    public String trigger;
    public String task;
    public String status;

    @Column(columnDefinition = "text")
    public String resultText;
    public String sessionId;

    @Column(columnDefinition = "text")
    public String errorMsg;
    public Instant startedAt;
    public Instant finishedAt;

    protected AgentRunEntity() { /* JPA */ }

    static AgentRunEntity fromDomain(AgentRun r) {
        AgentRunEntity e = new AgentRunEntity();
        e.id = r.id();
        e.sceneId = r.sceneId();
        e.trigger = r.trigger();
        e.task = r.task();
        e.status = r.status();
        e.resultText = r.resultText();
        e.sessionId = r.sessionId();
        e.errorMsg = r.errorMsg();
        e.startedAt = r.startedAt() == null ? Instant.now() : r.startedAt();
        e.finishedAt = r.finishedAt();
        return e;
    }

    AgentRun toDomain() {
        return new AgentRun(id, sceneId, trigger, task, status, resultText,
                sessionId, errorMsg, startedAt, finishedAt);
    }
}

@Repository
interface AgentRunJpaRepository extends JpaRepository<AgentRunEntity, Long> {

    @Query("select r from AgentRunEntity r where (:sceneId is null or r.sceneId = :sceneId) order by r.id desc")
    List<AgentRunEntity> recent(@Param("sceneId") String sceneId, Pageable pageable);
}

@Component
class AgentRunRepositoryAdapter implements AgentRunRepository {

    private final AgentRunJpaRepository jpa;

    AgentRunRepositoryAdapter(AgentRunJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public AgentRun save(AgentRun run) {
        return jpa.save(AgentRunEntity.fromDomain(run)).toDomain();
    }

    @Override
    public Optional<AgentRun> findById(Long id) {
        return jpa.findById(id).map(AgentRunEntity::toDomain);
    }

    @Override
    public List<AgentRun> recent(String sceneId, int limit) {
        int n = Math.min(Math.max(limit, 1), 200);
        String sid = (sceneId == null || sceneId.isBlank()) ? null : sceneId;
        return jpa.recent(sid, Pageable.ofSize(n)).stream().map(AgentRunEntity::toDomain).toList();
    }
}
