package com.workbench.infra.m4;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ImageTaskJpa extends JpaRepository<ImageTaskEntity, Long> {

    @Query("""
        select t from ImageTaskEntity t
        where t.userId = :userId
          and (:status is null or :status = '' or t.status = :status)
        order by t.id desc
        """)
    Page<ImageTaskEntity> search(@Param("userId") Long userId,
                                 @Param("status") String status,
                                 Pageable pageable);
}
