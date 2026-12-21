package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface VaultMetaJpa extends JpaRepository<VaultMetaEntity, Long> {
    Optional<VaultMetaEntity> findByUserId(Long userId);
}
