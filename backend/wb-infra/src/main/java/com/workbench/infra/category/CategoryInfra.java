package com.workbench.infra.category;

import com.workbench.domain.category.Category;
import com.workbench.domain.category.CategoryRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Entity
@Table(name = "categories")
class CategoryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String name;
    public int sortOrder;
    public Instant createdAt;

    protected CategoryEntity() { /* JPA 需要 */ }

    static CategoryEntity fromDomain(Category c) {
        CategoryEntity e = new CategoryEntity();
        if (c.id() != null) e.id = c.id();
        e.name = c.name();
        e.sortOrder = c.sortOrder();
        e.createdAt = c.createdAt() == null ? Instant.now() : c.createdAt();
        return e;
    }

    Category toDomain() {
        return new Category(id, name, sortOrder, createdAt);
    }
}

@Repository
interface CategoryJpaRepository extends JpaRepository<CategoryEntity, Long> {

    List<CategoryEntity> findAllByOrderBySortOrderAscNameAsc();

    Optional<CategoryEntity> findByName(String name);
}

@Component
class CategoryRepositoryAdapter implements CategoryRepository {

    private final CategoryJpaRepository jpa;

    CategoryRepositoryAdapter(CategoryJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public List<Category> findAll() {
        return jpa.findAllByOrderBySortOrderAscNameAsc().stream()
                .map(CategoryEntity::toDomain).toList();
    }

    @Override
    public Optional<Category> findById(Long id) {
        return jpa.findById(id).map(CategoryEntity::toDomain);
    }

    @Override
    public Optional<Category> findByName(String name) {
        return jpa.findByName(name).map(CategoryEntity::toDomain);
    }

    @Override
    public Category save(Category c) {
        return jpa.save(CategoryEntity.fromDomain(c)).toDomain();
    }

    @Override
    public void delete(Long id) {
        jpa.deleteById(id);
    }
}
