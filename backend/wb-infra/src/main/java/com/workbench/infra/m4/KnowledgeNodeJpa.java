package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface KnowledgeNodeJpa extends JpaRepository<KnowledgeNodeEntity, Long> {
    List<KnowledgeNodeEntity> findByGraphIdOrderBySortOrderAscIdAsc(Long graphId);

    List<KnowledgeNodeEntity> findByParentId(Long parentId);

    void deleteByGraphId(Long graphId);
}
