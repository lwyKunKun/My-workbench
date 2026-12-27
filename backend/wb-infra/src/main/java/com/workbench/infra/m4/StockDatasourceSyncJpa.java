package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

public interface StockDatasourceSyncJpa extends JpaRepository<StockDatasourceSyncEntity, Integer> {
}
