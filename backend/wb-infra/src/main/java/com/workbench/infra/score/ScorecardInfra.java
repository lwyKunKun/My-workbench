package com.workbench.infra.score;

import com.workbench.domain.score.Scorecard;
import com.workbench.domain.score.ScorecardRepository;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Entity
@Table(name = "scorecards")
class ScorecardEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String name;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String hardJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String redJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String bonusJson;

    public Instant createdAt;
    public Instant updatedAt;

    protected ScorecardEntity() { /* JPA 需要 */ }

    static ScorecardEntity fromDomain(Scorecard c) {
        ScorecardEntity e = new ScorecardEntity();
        // 注意：不回填旧 id——IDENTITY 策略下带 id 的 save 会走 merge/UPDATE，
        // 库里没有该行就抛乐观锁异常（导入器踩过的坑）。旧 id 无外部引用，放弃即可
        e.name = c.name();
        e.hardJson = c.hardJson();
        e.redJson = c.redJson();
        e.bonusJson = c.bonusJson();
        e.createdAt = c.createdAt() == null ? Instant.now() : c.createdAt();
        e.updatedAt = Instant.now();
        return e;
    }

    Scorecard toDomain() {
        return new Scorecard(id, name, hardJson, redJson, bonusJson, createdAt, updatedAt);
    }
}

@Repository
interface ScorecardJpaRepository extends JpaRepository<ScorecardEntity, Long> {

    List<ScorecardEntity> findAllByOrderByIdDesc();
}

@Component
class ScorecardRepositoryAdapter implements ScorecardRepository {

    private final ScorecardJpaRepository jpa;

    ScorecardRepositoryAdapter(ScorecardJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Scorecard save(Scorecard card) {
        return jpa.save(ScorecardEntity.fromDomain(card)).toDomain();
    }

    @Override
    public Optional<Scorecard> findById(Long id) {
        return jpa.findById(id).map(ScorecardEntity::toDomain);
    }

    @Override
    public List<Scorecard> list() {
        return jpa.findAllByOrderByIdDesc().stream().map(ScorecardEntity::toDomain).toList();
    }

    @Override
    public void delete(Long id) {
        jpa.deleteById(id);
    }
}
