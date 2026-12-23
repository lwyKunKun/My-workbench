package com.workbench.infra.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AiSkillJpa extends JpaRepository<AiSkillEntity, Long> {
    Optional<AiSkillEntity> findByName(String name);

    boolean existsByName(String name);

    List<AiSkillEntity> findByEnabledTrueOrderBySortOrderAscIdAsc();
}
