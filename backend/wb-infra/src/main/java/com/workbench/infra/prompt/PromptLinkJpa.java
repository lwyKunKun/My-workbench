package com.workbench.infra.prompt;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PromptLinkJpa extends JpaRepository<PromptLinkEntity, Long> {
    List<PromptLinkEntity> findByPromptIdOrderBySortAscIdAsc(Long promptId);

    void deleteByPromptId(Long promptId);

    void deleteByPromptIdIn(List<Long> promptIds);
}
