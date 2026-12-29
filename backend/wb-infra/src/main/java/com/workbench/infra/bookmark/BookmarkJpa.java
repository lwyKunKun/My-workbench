package com.workbench.infra.bookmark;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface BookmarkJpa extends JpaRepository<BookmarkEntity, Integer> {
    List<BookmarkEntity> findAllByOrderByPinnedDescCreateTimeDescIdDesc();

    @Query("SELECT b.url FROM BookmarkEntity b")
    List<String> findAllUrls();

    java.util.Optional<BookmarkEntity> findByUrl(String url);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE BookmarkEntity b SET b.openCount = COALESCE(b.openCount, 0) + 1, b.lastOpenTime = CURRENT_TIMESTAMP, b.updateTime = CURRENT_TIMESTAMP WHERE b.id = :id")
    int incrementOpenCount(@Param("id") Integer id);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE BookmarkEntity b SET b.categoryId = NULL WHERE b.categoryId = :categoryId")
    int clearCategory(@Param("categoryId") Integer categoryId);
}
