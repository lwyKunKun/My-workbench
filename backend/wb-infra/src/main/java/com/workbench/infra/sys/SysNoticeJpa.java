package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysNoticeJpa extends JpaRepository<SysNoticeEntity, Long> {
  @Query("""
    select n from SysNoticeEntity n
    where (:title is null or :title = '' or n.noticeTitle like concat('%', cast(:title as string), '%'))
      and (:type is null or :type = '' or n.noticeType = :type)
      and (:status is null or :status = '' or n.status = :status)
    order by n.noticeId desc
    """)
  Page<SysNoticeEntity> search(@Param("title") String title, @Param("type") String type,
                               @Param("status") String status, Pageable pageable);
}
