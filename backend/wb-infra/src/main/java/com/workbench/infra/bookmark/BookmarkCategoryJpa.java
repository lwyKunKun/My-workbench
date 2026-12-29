package com.workbench.infra.bookmark;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BookmarkCategoryJpa extends JpaRepository<BookmarkCategoryEntity, Integer> {
    List<BookmarkCategoryEntity> findAllByOrderBySortAscIdAsc();

    Optional<BookmarkCategoryEntity> findByName(String name);

    boolean existsByName(String name);
}
