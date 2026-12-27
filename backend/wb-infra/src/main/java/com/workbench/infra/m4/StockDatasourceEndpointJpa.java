package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StockDatasourceEndpointJpa extends JpaRepository<StockDatasourceEndpointEntity, Integer> {

    List<StockDatasourceEndpointEntity> findByFollowedOrderById(String followed);

    StockDatasourceEndpointEntity findByFuncName(String funcName);
}
