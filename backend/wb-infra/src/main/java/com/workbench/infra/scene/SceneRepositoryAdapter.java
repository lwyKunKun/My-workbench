package com.workbench.infra.scene;

import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** 领域端口 SceneRepository 的 JPA 实现。 */
@Component
public class SceneRepositoryAdapter implements SceneRepository {

    private final SceneJpaRepository jpa;

    public SceneRepositoryAdapter(SceneJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public List<Scene> findAll() {
        return jpa.findAll().stream().map(SceneRepositoryAdapter::toDomain).toList();
    }

    @Override
    public Optional<Scene> findById(String id) {
        return jpa.findById(id).map(SceneRepositoryAdapter::toDomain);
    }

    @Override
    public void updateProjectRoot(String id, String projectRoot) {
        jpa.findById(id).ifPresent(e -> {
            e.projectRoot = projectRoot;
            jpa.save(e);
        });
    }

    @Override
    public void delete(String id) {
        jpa.deleteById(id);
    }

    @Override
    public Scene save(Scene scene) {
        SceneEntity saved = jpa.save(toEntity(scene));
        return new Scene(saved.id, saved.name, saved.icon, saved.category, saved.duty,
                saved.description, saved.cols, saved.sortOrder, saved.skillsList(),
                saved.projectRoot, saved.createdAt, saved.updatedAt);
    }

    private static Scene toDomain(SceneEntity e) {
        return new Scene(e.id, e.name, e.icon, e.category, e.duty, e.description,
                e.cols, e.sortOrder, e.skillsList(), e.projectRoot, e.createdAt, e.updatedAt);
    }

    private static SceneEntity toEntity(Scene s) {
        return new SceneEntity(s.id(), s.name(), s.icon(), s.category(), s.duty(),
                s.description(), s.cols(), s.sortOrder(), s.skills(), s.projectRoot(),
                s.createdAt() == null ? Instant.now() : s.createdAt(),
                Instant.now());
    }
}
