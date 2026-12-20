package com.workbench.api;

import com.workbench.application.actlog.ActLogService;
import com.workbench.application.category.CategoriesService;
import com.workbench.application.memory.MemoryService;
import com.workbench.application.projectfs.ProjectFsService;
import com.workbench.application.panel.PanelService;
import com.workbench.application.scene.SceneService;
import com.workbench.domain.actlog.ActLogRepository;
import com.workbench.domain.category.CategoryRepository;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.toolinv.ToolInvocationRepository;
import com.workbench.domain.panel.PanelRepository;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 工作台后端启动类。
 * 依赖方向：api → application → domain ← infra；
 * JPA 仓储/实体的扫描装配在 infra 的 InfraJpaConfig。
 */
@SpringBootApplication(scanBasePackages = "com.workbench")
@EnableScheduling   // 周报素材：周日 23:50 自动聚合
public class WorkbenchApplication {

    public static void main(String[] args) {
        SpringApplication.run(WorkbenchApplication.class, args);
    }

    /** 应用层装配：领域端口由 infra 的 @Component 适配器提供。 */
    @Bean
    public SceneService sceneService(SceneRepository scenes, MemoryReader memory, PanelRepository panels) {
        return new SceneService(scenes, memory, panels);
    }

    @Bean
    public PanelService panelService(PanelRepository panels) {
        return new PanelService(panels);
    }

    @Bean
    public ActLogService actLogService(ActLogRepository actLogs) {
        return new ActLogService(actLogs);
    }

    @Bean
    public MemoryService memoryService(MemoryReader memory) {
        return new MemoryService(memory);
    }

    @Bean
    public ProjectFsService projectFsService(com.workbench.domain.scene.SceneRepository scenes) {
        return new ProjectFsService(scenes);
    }

    @Bean
    public CategoriesService categoriesService(CategoryRepository categories, com.workbench.domain.scene.SceneRepository scenes) {
        return new CategoriesService(categories, scenes);
    }
}
