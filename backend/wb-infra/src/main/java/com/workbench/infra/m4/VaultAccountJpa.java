package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VaultAccountJpa extends JpaRepository<VaultAccountEntity, Long> {
    List<VaultAccountEntity> findByItemIdOrderBySortOrderAscIdAsc(Long itemId);

    void deleteByItemId(Long itemId);

    void deleteByItemIdIn(List<Long> itemIds);
}
