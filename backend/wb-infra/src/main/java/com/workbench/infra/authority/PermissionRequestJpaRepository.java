package com.workbench.infra.authority;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PermissionRequestJpaRepository extends JpaRepository<PermissionRequestEntity, String> {

    List<PermissionRequestEntity> findBySessionIdAndStatusOrderByCreatedAtDesc(
            String sessionId, String status);

    List<PermissionRequestEntity> findByStatusOrderByCreatedAtDesc(String status);
}

interface WriteLogJpaRepository extends JpaRepository<WriteLogEntity, Long> {

    @Query("select w from WriteLogEntity w where (:sceneId is null or w.sceneId = :sceneId) order by w.ts desc")
    List<WriteLogEntity> findRecent(@Param("sceneId") String sceneId, Pageable pageable);
}
