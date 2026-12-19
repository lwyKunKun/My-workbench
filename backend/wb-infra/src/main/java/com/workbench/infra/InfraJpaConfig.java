package com.workbench.infra;

import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

/**
 * JPA 装配 —— 放 infra 而不是启动类：
 * ① 仓储/实体都在 infra 包，Boot 4 默认只扫启动类所在包，这里显式指过去；
 * ② wb-api 对 infra 是 runtime 依赖，注解放启动类会要求编译期 JPA 依赖，破坏分层。
 */
@Configuration
@EnableJpaRepositories(basePackages = "com.workbench.infra")
@EntityScan(basePackages = "com.workbench.infra")
public class InfraJpaConfig {
}
