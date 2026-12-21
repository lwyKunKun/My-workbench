package com.workbench.infra.dev;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DevTemplateJpa extends JpaRepository<DevTemplateEntity, Long> {

    @Query("""
        select t from DevTemplateEntity t
        where (:title is null or :title = '' or lower(t.title) like lower(concat('%', cast(:title as string), '%')))
          and (:status is null or :status = '' or t.status = :status)
        order by t.sort asc, t.id desc
        """)
    Page<DevTemplateEntity> search(@Param("title") String title,
                                   @Param("status") String status,
                                   Pageable pageable);
}
