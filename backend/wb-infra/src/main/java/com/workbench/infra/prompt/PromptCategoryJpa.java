package com.workbench.infra.prompt;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PromptCategoryJpa extends JpaRepository<PromptCategoryEntity, Long> {
    List<PromptCategoryEntity> findAllByOrderBySortAscIdDesc();

    boolean existsById(Long id);
}
