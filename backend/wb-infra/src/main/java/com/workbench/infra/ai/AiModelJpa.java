package com.workbench.infra.ai;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AiModelJpa extends JpaRepository<AiModelEntity, Long> {

    @Query("""
        select m from AiModelEntity m
        where (:modelType is null or :modelType = '' or m.modelType = :modelType)
          and (:providerCode is null or :providerCode = '' or m.providerCode = :providerCode)
          and (:status is null or :status = '' or m.status = :status)
        order by m.sortOrder asc, m.id desc
        """)
    Page<AiModelEntity> search(@Param("modelType") String modelType,
                               @Param("providerCode") String providerCode,
                               @Param("status") String status,
                               Pageable pageable);

    List<AiModelEntity> findByModelTypeAndStatusOrderBySortOrderAscIdAsc(String modelType, String status);

    long countByProviderCode(String providerCode);

    List<AiModelEntity> findByProviderCodeAndModelType(String providerCode, String modelType);

    java.util.Optional<AiModelEntity> findFirstByProviderCodeAndModelTypeAndModelKey(String providerCode, String modelType, String modelKey);
}
