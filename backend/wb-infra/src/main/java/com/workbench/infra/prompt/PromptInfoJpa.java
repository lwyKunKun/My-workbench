package com.workbench.infra.prompt;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PromptInfoJpa extends JpaRepository<PromptInfoEntity, Long> {

    @Query("""
        select p from PromptInfoEntity p
        where (:title is null or :title = '' or lower(p.title) like lower(concat('%', cast(:title as string), '%'))
               or lower(p.description) like lower(concat('%', cast(:title as string), '%')))
          and (:categoryId is null or p.categoryId = :categoryId)
          and (:promptType is null or :promptType = '' or p.promptType = :promptType)
          and (:status is null or :status = '' or p.status = :status)
          and (:isPublic is null or :isPublic = '' or p.isPublic = :isPublic)
        order by p.sort asc, p.id desc
        """)
    Page<PromptInfoEntity> search(@Param("title") String title,
                                  @Param("categoryId") Long categoryId,
                                  @Param("promptType") String promptType,
                                  @Param("status") String status,
                                  @Param("isPublic") String isPublic,
                                  Pageable pageable);

    long countByCategoryId(Long categoryId);
}
