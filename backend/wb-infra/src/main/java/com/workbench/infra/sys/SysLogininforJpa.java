package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysLogininforJpa extends JpaRepository<SysLogininforEntity, Long> {
  @Query("""
    select l from SysLogininforEntity l
    where (:userName is null or :userName = '' or l.userName like concat('%', cast(:userName as string), '%'))
      and (:status is null or :status = '' or l.status = :status)
    order by l.infoId desc
    """)
  Page<SysLogininforEntity> search(@Param("userName") String userName, @Param("status") String status, Pageable pageable);
}
