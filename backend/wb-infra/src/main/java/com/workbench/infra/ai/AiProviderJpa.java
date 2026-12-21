package com.workbench.infra.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AiProviderJpa extends JpaRepository<AiProviderEntity, Long> {
    List<AiProviderEntity> findAllByOrderBySortOrderAscIdAsc();

    Optional<AiProviderEntity> findByCode(String code);

    boolean existsByCode(String code);
}
