package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GraphPlanSessionJpa extends JpaRepository<GraphPlanSessionEntity, Long> {
    List<GraphPlanSessionEntity> findTop20ByUserIdOrderByIdDesc(Long userId);
}
