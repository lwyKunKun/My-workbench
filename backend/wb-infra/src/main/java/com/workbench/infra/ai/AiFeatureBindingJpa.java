package com.workbench.infra.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiFeatureBindingJpa extends JpaRepository<AiFeatureBindingEntity, Long> {
    Optional<AiFeatureBindingEntity> findByFeatureCode(String featureCode);
}
