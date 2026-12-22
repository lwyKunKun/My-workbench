package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface KnowledgeGraphJpa extends JpaRepository<KnowledgeGraphEntity, Long> {
    List<KnowledgeGraphEntity> findAllByOrderByIdDesc();
}
