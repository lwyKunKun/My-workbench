package com.workbench.infra.idea;

import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.IdeaRepository;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Entity
@Table(name = "ideas")
class IdeaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long userId;

    @Column(columnDefinition = "text")
    public String text;
    public String tags;
    public String status;

    @Column(columnDefinition = "text")
    public String advice;
    public Instant adviceAt;
    public Instant createdAt;
    public Instant updatedAt;

    protected IdeaEntity() { /* JPA */ }

    static IdeaEntity fromDomain(Idea i) {
        IdeaEntity e = new IdeaEntity();
        e.id = i.id();
        e.userId = i.userId();
        e.text = i.text();
        e.tags = i.tags();
        e.status = i.status();
        e.advice = i.advice();
        e.adviceAt = i.adviceAt();
        e.createdAt = i.createdAt() == null ? Instant.now() : i.createdAt();
        e.updatedAt = Instant.now();
        return e;
    }

    Idea toDomain() {
        return new Idea(id, userId, text, tags, status,
                advice == null ? "" : advice, adviceAt, createdAt, updatedAt);
    }
}

@Repository
interface IdeaJpaRepository extends JpaRepository<IdeaEntity, Long> {
}

@Component
class IdeaRepositoryAdapter implements IdeaRepository {

    private final IdeaJpaRepository jpa;

    IdeaRepositoryAdapter(IdeaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Idea save(Idea idea) {
        if (idea.id() == null) {
            return jpa.save(IdeaEntity.fromDomain(idea)).toDomain();
        }
        IdeaEntity e = jpa.findById(idea.id()).orElseGet(IdeaEntity::new);
        e.id = idea.id();
        e.userId = idea.userId();
        e.text = idea.text();
        e.tags = idea.tags();
        e.status = idea.status();
        e.advice = idea.advice();
        e.adviceAt = idea.adviceAt();
        if (e.createdAt == null) e.createdAt = idea.createdAt() == null ? Instant.now() : idea.createdAt();
        e.updatedAt = Instant.now();
        return jpa.save(e).toDomain();
    }

    @Override
    public Optional<Idea> findById(Long id) {
        return jpa.findById(id).map(IdeaEntity::toDomain);
    }

    @Override
    public List<Idea> filter(String status, String q, Long userId) {
        List<Idea> all = new ArrayList<>(jpa.findAll().stream().map(IdeaEntity::toDomain).toList());
        all.sort(Comparator.comparing(Idea::id, Comparator.nullsLast(Long::compareTo)).reversed());
        String st = status == null ? "" : status.trim();
        String qq = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return all.stream()
                .filter(i -> userId == null || userId.equals(i.userId()) || i.userId() == null)
                .filter(i -> st.isEmpty() || st.equals(i.status()))
                .filter(i -> qq.isEmpty()
                        || contains(i.text(), qq)
                        || contains(i.tags(), qq)
                        || contains(i.advice(), qq))
                .toList();
    }

    private static boolean contains(String s, String q) {
        return s != null && s.toLowerCase(Locale.ROOT).contains(q);
    }

    @Override
    public void delete(Long id) {
        jpa.deleteById(id);
    }
}
