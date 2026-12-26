package com.workbench.infra.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface AiUsageLogJpa extends JpaRepository<AiUsageLogEntity, Long> {
    List<AiUsageLogEntity> findByStatDate(LocalDate statDate);
}
