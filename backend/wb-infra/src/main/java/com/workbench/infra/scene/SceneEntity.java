package com.workbench.infra.scene;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.domain.scene.Scene;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;

/**
 * scenes 表的 JPA 映射。字段与领域模型 Scene 一一对应。
 */
@Entity
@Table(name = "scenes")
public class SceneEntity {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Id
    public String id;

    public String name;
    public String icon;
    public String category;
    public String duty;
    public String description;
    public int cols;
    public int sortOrder;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String skills;

    public String projectRoot;

    public Instant createdAt;
    public Instant updatedAt;

    protected SceneEntity() { /* JPA 需要 */ }

    public SceneEntity(String id, String name, String icon, String category,
                       String duty, String description, int cols, int sortOrder,
                       List<String> skills, String projectRoot, Instant createdAt, Instant updatedAt) {
        this.id = id;
        this.name = name;
        this.icon = icon;
        this.category = category;
        this.duty = duty;
        this.description = description;
        this.cols = cols;
        this.sortOrder = sortOrder;
        this.skills = toJson(skills);
        this.projectRoot = projectRoot;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    static SceneEntity fromDomain(Scene s) {
        return new SceneEntity(s.id(), s.name(), s.icon(), s.category(), s.duty(),
                s.description(), s.cols(), s.sortOrder(), s.skills(), s.projectRoot(),
                s.createdAt() == null ? Instant.now() : s.createdAt(),
                Instant.now());
    }

    Scene toDomain() {
        return new Scene(id, name, icon, category, duty, description, cols, sortOrder,
                fromJson(skills), projectRoot, createdAt, updatedAt);
    }

    /** 给适配器复用：skills JSON → List。 */
    List<String> skillsList() {
        return fromJson(skills);
    }

    private static String toJson(List<String> skills) {
        try {
            return MAPPER.writeValueAsString(skills == null ? List.of() : skills);
        } catch (Exception e) {
            return "[]";
        }
    }

    private static List<String> fromJson(String json) {
        try {
            return MAPPER.readValue(json == null ? "[]" : json, new TypeReference<List<String>>() { });
        } catch (Exception e) {
            return List.of();
        }
    }
}
