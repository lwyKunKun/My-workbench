package com.workbench.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 工作台后端启动类（管理后台）。
 * 依赖方向：api → application → domain ← infra。
 * JPA 扫描在 infra 的 InfraJpaConfig。
 */
@SpringBootApplication(scanBasePackages = "com.workbench")
@EnableScheduling
public class WorkbenchApplication {

    public static void main(String[] args) {
        SpringApplication.run(WorkbenchApplication.class, args);
    }
}
