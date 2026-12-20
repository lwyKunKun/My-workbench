package com.workbench.infra.idea;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.Idea.IdeaRound;
import com.workbench.domain.idea.IdeaRepository;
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

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String rounds;

    public Instant createdAt;
    public Instant updatedAt;

    protected IdeaEntity() { /* JPA */ }
}

@Repository
interface IdeaJpaRepository extends JpaRepository<IdeaEntity, Long> {
}

@Component
class IdeaRepositoryAdapter implements IdeaRepository {

    private static final ObjectMapper M = new ObjectMapper();
    private final IdeaJpaRepository jpa;

    IdeaRepositoryAdapter(IdeaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Idea save(Idea idea) {
        IdeaEntity e;
        if (idea.id() == null) {
            e = new IdeaEntity();
            e.createdAt = idea.createdAt() == null ? Instant.now() : idea.createdAt();
        } else {
            e = jpa.findById(idea.id()).orElseGet(IdeaEntity::new);
            e.id = idea.id();
            if (e.createdAt == null) {
                e.createdAt = idea.createdAt() == null ? Instant.now() : idea.createdAt();
            }
        }
        e.userId = idea.userId();
        e.text = idea.text();
        e.tags = idea.tags();
        e.status = idea.status();
        e.advice = idea.advice();
        e.adviceAt = idea.adviceAt();
        e.rounds = toJson(idea.rounds());
        e.updatedAt = Instant.now();
        return toDomain(jpa.save(e));
    }

    @Override
    public Optional<Idea> findById(Long id) {
        return jpa.findById(id).map(this::toDomain);
    }

    @Override
    public List<Idea> filter(String status, String q, Long userId) {
        List<Idea> all = new ArrayList<>(jpa.findAll().stream().map(this::toDomain).toList());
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

    @Override
    public void delete(Long id) {
        jpa.deleteById(id);
    }

    private Idea toDomain(IdeaEntity e) {
        return new Idea(e.id, e.userId, e.text, e.tags, e.status,
                e.advice == null ? "" : e.advice, e.adviceAt,
                fromJson(e.rounds), e.createdAt, e.updatedAt);
    }

    private static String toJson(List<IdeaRound> rounds) {
        try {
            return M.writeValueAsString(rounds == null ? List.of() : rounds);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private static List<IdeaRound> fromJson(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            List<IdeaRound> list = M.readValue(json, new TypeReference<List<IdeaRound>>() {});
            return list == null ? List.of() : list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static boolean contains(String s, String q) {
        return s != null && s.toLowerCase(Locale.ROOT).contains(q);
    }
}
