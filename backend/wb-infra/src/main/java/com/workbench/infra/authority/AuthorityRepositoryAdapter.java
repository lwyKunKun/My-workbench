package com.workbench.infra.authority;

import com.workbench.domain.authority.AuthorityRepository;
import com.workbench.domain.authority.PermissionRequest;
import com.workbench.domain.authority.WriteLog;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Component
public class AuthorityRepositoryAdapter implements AuthorityRepository {

    private final PermissionRequestJpaRepository permJpa;
    private final WriteLogJpaRepository writeJpa;

    public AuthorityRepositoryAdapter(PermissionRequestJpaRepository permJpa,
                                      WriteLogJpaRepository writeJpa) {
        this.permJpa = permJpa;
        this.writeJpa = writeJpa;
    }

    @Override
    public PermissionRequest save(PermissionRequest r) {
        return permJpa.save(PermissionRequestEntity.fromDomain(r)).toDomain();
    }

    @Override
    public Optional<PermissionRequest> findById(String id) {
        return permJpa.findById(id).map(PermissionRequestEntity::toDomain);
    }

    @Override
    public List<PermissionRequest> findPending(String sessionId) {
        List<PermissionRequestEntity> bySession = (sessionId == null || sessionId.isBlank())
                ? List.of()
                : permJpa.findBySessionIdAndStatusOrderByCreatedAtDesc(sessionId, "pending");
        if (!bySession.isEmpty()) {
            return bySession.stream().map(PermissionRequestEntity::toDomain).toList();
        }
        // 会话维度没有挂起的，看全局（多面板共享一张审批队列）
        return permJpa.findByStatusOrderByCreatedAtDesc("pending").stream()
                .map(PermissionRequestEntity::toDomain).toList();
    }

    @Override
    public PermissionRequest updateStatus(String id, String status) {
        PermissionRequestEntity e = permJpa.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("权限申请不存在: " + id));
        e.status = status;
        e.decidedAt = Instant.now();
        return permJpa.save(e).toDomain();
    }

    @Override
    public WriteLog appendWriteLog(WriteLog log) {
        return writeJpa.save(WriteLogEntity.fromDomain(log)).toDomain();
    }

    @Override
    public List<WriteLog> recentWriteLogs(String sceneId, int limit) {
        String sid = (sceneId == null || sceneId.isBlank()) ? null : sceneId;
        return writeJpa.findRecent(sid, PageRequest.of(0, Math.min(Math.max(limit, 1), 200)))
                .stream().map(WriteLogEntity::toDomain).toList();
    }
}
