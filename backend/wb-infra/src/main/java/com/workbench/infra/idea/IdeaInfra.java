package com.workbench.infra.idea;

import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.IdeaRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Entity
@Table(name = "ideas")
class IdeaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long userId;
    public String text;
    public String tags;
    public String status;
    public Instant createdAt;
    public Instant updatedAt;

    protected IdeaEntity() { /* JPA 需要 */ }

    static IdeaEntity fromDomain(Idea i) {
        IdeaEntity e = new IdeaEntity();
        e.userId = i.userId();
        e.text = i.text();
        e.tags = i.tags();
        e.status = i.status();
        e.createdAt = i.createdAt() == null ? Instant.now() : i.createdAt();
        e.updatedAt = Instant.now();
        return e;
    }

    Idea toDomain() {
        return new Idea(id, userId, text, tags, status, createdAt, updatedAt);
    }
}

@Repository
interface IdeaJpaRepository extends JpaRepository<IdeaEntity, Long> {

    List<IdeaEntity> findByUserIdOrderByUpdatedAtDesc(Long userId, Pageable pageable);

    List<IdeaEntity> findByUserIdAndStatusOrderByUpdatedAtDesc(Long userId, String status, Pageable pageable);

    List<IdeaEntity> findAllByOrderByUpdatedAtDesc(Pageable pageable);

    List<IdeaEntity> findByStatusOrderByUpdatedAtDesc(String status, Pageable pageable);
}

@Component
class IdeaRepositoryAdapter implements IdeaRepository {

    private final IdeaJpaRepository jpa;

    IdeaRepositoryAdapter(IdeaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Idea save(Idea idea) {
        // 注意：不回填旧 id（IDENTITY 策略下带 id 的 save 会走 merge/UPDATE 抛乐观锁）
        return jpa.save(IdeaEntity.fromDomain(idea)).toDomain();
    }

    @Override
    public Optional<Idea> findById(Long id) {
        return jpa.findById(id).map(IdeaEntity::toDomain);
    }

    @Override
    public List<Idea> list(String status, Long userId, int limit) {
        Pageable page = Pageable.ofSize(Math.min(Math.max(limit, 1), 500));
        List<IdeaEntity> rows;
        if (userId == null) {
            rows = (status == null || status.isBlank())
                    ? jpa.findAllByOrderByUpdatedAtDesc(page)
                    : jpa.findByStatusOrderByUpdatedAtDesc(status, page);
        } else {
            rows = (status == null || status.isBlank())
                    ? jpa.findByUserIdOrderByUpdatedAtDesc(userId, page)
                    : jpa.findByUserIdAndStatusOrderByUpdatedAtDesc(userId, status, page);
        }
        return rows.stream().map(IdeaEntity::toDomain).toList();
    }

    @Override
    public void delete(Long id) {
        jpa.deleteById(id);
    }
}
