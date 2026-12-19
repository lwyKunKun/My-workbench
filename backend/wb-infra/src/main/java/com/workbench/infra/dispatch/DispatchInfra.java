package com.workbench.infra.dispatch;

import com.workbench.domain.dispatch.DispatchOrder;
import com.workbench.domain.dispatch.DispatchRepository;
import jakarta.persistence.Entity;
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
@Table(name = "dispatch_orders")
class DispatchOrderEntity {

    @Id
    public String hash;
    public String topic;
    public String fromScene;
    public String toScene;
    public String kind;
    public String body;
    public String status;
    public String ackConclusion;
    public String ackPath;
    public Instant ackedAt;
    public Instant createdAt;

    protected DispatchOrderEntity() { /* JPA 需要 */ }

    static DispatchOrderEntity fromDomain(DispatchOrder o) {
        DispatchOrderEntity e = new DispatchOrderEntity();
        e.hash = o.hash();
        e.topic = o.topic();
        e.fromScene = o.fromScene();
        e.toScene = o.toScene();
        e.kind = o.kind();
        e.body = o.body();
        e.status = o.status();
        e.ackConclusion = o.ackConclusion();
        e.ackPath = o.ackPath();
        e.ackedAt = o.ackedAt();
        e.createdAt = o.createdAt() == null ? Instant.now() : o.createdAt();
        return e;
    }

    DispatchOrder toDomain() {
        return new DispatchOrder(hash, topic, fromScene, toScene, kind, body,
                status, ackConclusion, ackPath, ackedAt, createdAt);
    }
}

@Repository
interface DispatchJpaRepository extends JpaRepository<DispatchOrderEntity, String> {

    @Query("select d from DispatchOrderEntity d where :sceneId is null "
            + "or d.fromScene = :sceneId or d.toScene = :sceneId order by d.createdAt desc")
    List<DispatchOrderEntity> listRecent(@Param("sceneId") String sceneId, Pageable pageable);
}

@Component
class DispatchRepositoryAdapter implements DispatchRepository {

    private final DispatchJpaRepository jpa;

    DispatchRepositoryAdapter(DispatchJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public DispatchOrder save(DispatchOrder order) {
        return jpa.save(DispatchOrderEntity.fromDomain(order)).toDomain();
    }

    @Override
    public Optional<DispatchOrder> findById(String hash) {
        return jpa.findById(hash).map(DispatchOrderEntity::toDomain);
    }

    @Override
    public List<DispatchOrder> list(String sceneId, int limit) {
        String sid = (sceneId == null || sceneId.isBlank()) ? null : sceneId;
        return jpa.listRecent(sid, Pageable.ofSize(Math.min(Math.max(limit, 1), 200)))
                .stream().map(DispatchOrderEntity::toDomain).toList();
    }
}
