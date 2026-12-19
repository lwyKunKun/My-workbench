package com.workbench.infra.actlog;

import com.workbench.domain.actlog.ActLog;
import com.workbench.domain.actlog.ActLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

@Component
public class ActLogRepositoryAdapter implements ActLogRepository {

    private final ActLogJpaRepository jpa;

    public ActLogRepositoryAdapter(ActLogJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public ActLog append(ActLog entry) {
        return jpa.save(ActLogEntity.fromDomain(entry)).toDomain();
    }

    @Override
    public List<ActLog> recent(String sceneId, Long userId, int limit) {
        PageRequest page = PageRequest.of(0, Math.min(Math.max(limit, 1), 5000));
        String sid = (sceneId == null || sceneId.isBlank()) ? null : sceneId;
        List<ActLogEntity> rows = (userId == null)
                ? jpa.findRecent(sid, page)
                : jpa.findRecentOfUser(sid, userId, page);
        return rows.stream().map(ActLogEntity::toDomain).toList();
    }

    @Override
    public List<ActLog> since(String sceneId, Long userId, Instant from, int limit) {
        PageRequest page = PageRequest.of(0, Math.min(Math.max(limit, 1), 5000));
        String sid = (sceneId == null || sceneId.isBlank()) ? null : sceneId;
        List<ActLogEntity> rows = (userId == null)
                ? jpa.findSince(sid, from, page)
                : jpa.findSinceOfUser(sid, userId, from, page);
        return rows.stream().map(ActLogEntity::toDomain).toList();
    }
}
