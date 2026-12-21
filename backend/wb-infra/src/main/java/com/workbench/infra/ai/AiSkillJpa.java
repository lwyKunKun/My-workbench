package com.workbench.infra.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiSkillJpa extends JpaRepository<AiSkillEntity, Long> {
    Optional<AiSkillEntity> findByName(String name);

    boolean existsByName(String name);
}
