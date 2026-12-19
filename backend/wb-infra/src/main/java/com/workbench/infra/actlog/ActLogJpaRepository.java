package com.workbench.infra.actlog;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface ActLogJpaRepository extends JpaRepository<ActLogEntity, Long> {

    // userId 为 null 时由 Adapter 分派到带 user 条件的变体，这里只做「全部」口径
    @Query("select a from ActLogEntity a where (:sceneId is null or a.sceneId = :sceneId) order by a.ts desc")
    List<ActLogEntity> findRecent(@Param("sceneId") String sceneId, Pageable pageable);

    @Query("select a from ActLogEntity a where (:sceneId is null or a.sceneId = :sceneId) "
            + "and a.ts >= :from order by a.ts asc")
    List<ActLogEntity> findSince(@Param("sceneId") String sceneId,
                                 @Param("from") Instant from, Pageable pageable);

    @Query("select a from ActLogEntity a where (:sceneId is null or a.sceneId = :sceneId) "
            + "and (a.userId = :userId or a.userId is null) order by a.ts desc")
    List<ActLogEntity> findRecentOfUser(@Param("sceneId") String sceneId,
                                        @Param("userId") Long userId, Pageable pageable);

    @Query("select a from ActLogEntity a where (:sceneId is null or a.sceneId = :sceneId) "
            + "and (a.userId = :userId or a.userId is null) and a.ts >= :from order by a.ts asc")
    List<ActLogEntity> findSinceOfUser(@Param("sceneId") String sceneId,
                                       @Param("userId") Long userId,
                                       @Param("from") Instant from, Pageable pageable);
}
