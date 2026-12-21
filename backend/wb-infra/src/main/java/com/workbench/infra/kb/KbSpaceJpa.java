package com.workbench.infra.kb;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface KbSpaceJpa extends JpaRepository<KbSpaceEntity, Long> {
    List<KbSpaceEntity> findByStatusOrderByCreateTimeDesc(String status);

    List<KbSpaceEntity> findAllByOrderByIdAsc();
}
