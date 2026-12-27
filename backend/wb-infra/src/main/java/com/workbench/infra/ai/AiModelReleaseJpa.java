package com.workbench.infra.ai;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AiModelReleaseJpa extends JpaRepository<AiModelReleaseEntity, Long> {

    @Query("select r.modelKey from AiModelReleaseEntity r where r.providerCode = :providerCode")
    List<String> findModelKeysByProviderCode(@Param("providerCode") String providerCode);

    @Query("""
        select r from AiModelReleaseEntity r
        where (:statusGroup = '' or r.status = :statusGroup
               or (:statusGroup = 'unhandled' and r.status in ('new', 'baseline')))
        order by r.firstSeenAt desc, r.id desc
        """)
    Page<AiModelReleaseEntity> search(@Param("statusGroup") String statusGroup, Pageable pageable);

    List<AiModelReleaseEntity> findTop20ByReadFlagOrderByFirstSeenAtDescIdDesc(String readFlag);

    List<AiModelReleaseEntity> findByReadFlag(String readFlag);

    long countByReadFlag(String readFlag);

    long countByStatus(String status);
}
