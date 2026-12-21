package com.workbench.infra.sys;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SysMenuJpa extends JpaRepository<SysMenuEntity, Long> {
    List<SysMenuEntity> findByStatusOrderByParentIdAscOrderNumAsc(String status);
}
