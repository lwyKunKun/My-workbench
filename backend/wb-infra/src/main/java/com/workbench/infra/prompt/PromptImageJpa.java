package com.workbench.infra.prompt;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PromptImageJpa extends JpaRepository<PromptImageEntity, Long> {
    List<PromptImageEntity> findByPromptIdOrderBySortAscIdAsc(Long promptId);

    void deleteByPromptId(Long promptId);

    void deleteByPromptIdIn(List<Long> promptIds);
}
