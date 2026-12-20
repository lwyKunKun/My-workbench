package com.workbench.domain.category;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository {

    /** 全部分类（按 sort_order, name 排序）。 */
    List<Category> findAll();

    Optional<Category> findById(Long id);

    Optional<Category> findByName(String name);

    Category save(Category category);

    void delete(Long id);
}
