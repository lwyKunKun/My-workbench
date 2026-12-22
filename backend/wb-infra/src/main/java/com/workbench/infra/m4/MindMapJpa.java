package com.workbench.infra.m4;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MindMapJpa extends JpaRepository<MindMapEntity, Long> {

    @Query("""
        select m from MindMapEntity m
        where (:keyword is null or :keyword = ''
               or lower(m.title) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(m.summary) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(m.tags) like lower(concat('%', cast(:keyword as string), '%')))
        order by m.sortOrder asc, m.id desc
        """)
    Page<MindMapEntity> search(@Param("keyword") String keyword, Pageable pageable);
}
