package com.workbench.infra.kb;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WikiRootJpa extends JpaRepository<WikiRootEntity, Long> {
    Optional<WikiRootEntity> findByCode(String code);

    List<WikiRootEntity> findByEnabledOrderBySortOrderAscIdAsc(String enabled);

    List<WikiRootEntity> findAllByOrderBySortOrderAscIdAsc();

    Optional<WikiRootEntity> findFirstByIsDefaultTrueAndEnabled(String enabled);

    boolean existsByCode(String code);
}
