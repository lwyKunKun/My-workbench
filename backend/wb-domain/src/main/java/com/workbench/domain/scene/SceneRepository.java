package com.workbench.domain.scene;

import java.util.List;
import java.util.Optional;

/**
 * 场景仓储端口 —— 领域层只声明「需要什么」，实现（JPA/PG）在 infra 层。
 */
public interface SceneRepository {

    List<Scene> findAll();

    Optional<Scene> findById(String id);

    Scene save(Scene scene);

    void delete(String id);

    /** 更新场景绑定的项目目录（运行时导入器用）。 */
    void updateProjectRoot(String id, String projectRoot);
}
