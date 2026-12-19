package com.workbench.infra.scene;

import org.springframework.data.jpa.repository.JpaRepository;

/** Spring Data JPA 仓储——领域端口的技术实现底座。 */
public interface SceneJpaRepository extends JpaRepository<SceneEntity, String> {
}
