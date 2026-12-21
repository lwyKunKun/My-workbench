package com.workbench.infra.dev;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DevResourceJpa extends JpaRepository<DevResourceEntity, Long> {

    @Query("""
        select r from DevResourceEntity r
        where (:name is null or :name = '' or lower(r.name) like lower(concat('%', cast(:name as string), '%')))
          and (:resourceType is null or :resourceType = '' or r.resourceType = :resourceType)
          and (:status is null or :status = '' or r.status = :status)
        order by r.sort asc, r.id desc
        """)
    Page<DevResourceEntity> search(@Param("name") String name,
                                   @Param("resourceType") String resourceType,
                                   @Param("status") String status,
                                   Pageable pageable);
}
