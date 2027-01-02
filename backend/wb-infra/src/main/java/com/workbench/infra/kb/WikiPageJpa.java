package com.workbench.infra.kb;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WikiPageJpa extends JpaRepository<WikiPageEntity, Long> {
    Optional<WikiPageEntity> findByRootCodeAndPath(String rootCode, String path);

    List<WikiPageEntity> findByRootCodeOrderByPathAsc(String rootCode);

    List<WikiPageEntity> findByRootCodeAndPathStartingWithOrderByPathAsc(String rootCode, String prefix);

    long countByRootCode(String rootCode);

    void deleteByRootCodeAndPath(String rootCode, String path);
}
