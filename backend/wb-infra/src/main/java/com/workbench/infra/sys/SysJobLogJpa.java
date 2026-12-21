package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysJobLogJpa extends JpaRepository<SysJobLogEntity, Long> {
  @Query("""
    select l from SysJobLogEntity l
    where (:name is null or :name = '' or l.jobName like concat('%', cast(:name as string), '%'))
      and (:status is null or :status = '' or l.status = :status)
    order by l.jobLogId desc
    """)
  Page<SysJobLogEntity> search(@Param("name") String name, @Param("status") String status, Pageable pageable);
}
