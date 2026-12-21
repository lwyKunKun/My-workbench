package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysOperLogJpa extends JpaRepository<SysOperLogEntity, Long> {
  @Query("""
    select o from SysOperLogEntity o
    where (:title is null or :title = '' or o.title like concat('%', cast(:title as string), '%'))
      and (:operName is null or :operName = '' or o.operName like concat('%', cast(:operName as string), '%'))
      and (:status is null or :status = '' or o.status = :status)
    order by o.operId desc
    """)
  Page<SysOperLogEntity> search(@Param("title") String title, @Param("operName") String operName,
                                @Param("status") String status, Pageable pageable);
}
