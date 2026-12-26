package com.workbench.infra.m4;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GitHubRepoJpa extends JpaRepository<GitHubRepoEntity, Long> {

    boolean existsByRepoUrl(String repoUrl);

    @Query("""
        select g from GitHubRepoEntity g
        where (:keyword is null or :keyword = ''
               or lower(g.title) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(g.description) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(g.tags) like lower(concat('%', cast(:keyword as string), '%')))
          and (:language is null or :language = '' or g.language = :language)
        order by g.sortOrder asc, g.id desc
        """)
    Page<GitHubRepoEntity> search(@Param("keyword") String keyword,
                                  @Param("language") String language,
                                  Pageable pageable);
}
