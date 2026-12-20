package com.workbench.infra.settings;

import com.workbench.domain.settings.AppSettingRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Entity
@Table(name = "app_settings")
class AppSettingEntity {

    @Id
    public String key;
    public String value;
    public Instant updatedAt;

    protected AppSettingEntity() { /* JPA 需要 */ }

    AppSettingEntity(String key, String value) {
        this.key = key;
        this.value = value;
        this.updatedAt = Instant.now();
    }
}

@Repository
interface AppSettingJpaRepository extends JpaRepository<AppSettingEntity, String> {
}

@Component
class AppSettingRepositoryAdapter implements AppSettingRepository {

    private final AppSettingJpaRepository jpa;

    AppSettingRepositoryAdapter(AppSettingJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<String> get(String key) {
        return jpa.findById(key).map(e -> e.value);
    }

    @Override
    public void put(String key, String value) {
        jpa.save(new AppSettingEntity(key, value));
    }

    @Override
    public void remove(String key) {
        jpa.deleteById(key);
    }

    @Override
    public Map<String, String> all() {
        return jpa.findAll().stream()
                .collect(Collectors.toMap(e -> e.key, e -> e.value == null ? "" : e.value));
    }
}
