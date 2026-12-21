package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
public interface SysJobJpa extends JpaRepository<SysJobEntity, Long> {
  List<SysJobEntity> findByStatus(String status);
  @Query("""
    select j from SysJobEntity j
    where (:name is null or :name = '' or j.jobName like concat('%', cast(:name as string), '%'))
      and (:status is null or :status = '' or j.status = :status)
    order by j.jobId desc
    """)
  Page<SysJobEntity> search(@Param("name") String name, @Param("status") String status, Pageable pageable);
}
