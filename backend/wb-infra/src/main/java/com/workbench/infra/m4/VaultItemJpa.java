package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VaultItemJpa extends JpaRepository<VaultItemEntity, Long> {
    List<VaultItemEntity> findByUserIdOrderBySortOrderAscIdAsc(Long userId);
}
