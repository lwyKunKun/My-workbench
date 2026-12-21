package com.workbench.infra.m4;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface TaskJpa extends JpaRepository<TaskEntity, Long> {

    @Query("""
        select t from TaskEntity t
        where (:userId is null or t.userId = :userId)
          and (:status is null or :status = '' or t.status = :status)
          and (:priority is null or :priority = '' or t.priority = :priority)
          and (:keyword is null or :keyword = ''
               or lower(t.title) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(t.tags) like lower(concat('%', cast(:keyword as string), '%')))
        order by t.priority asc, t.dueTime asc nulls last, t.id desc
        """)
    Page<TaskEntity> search(@Param("userId") Long userId,
                            @Param("status") String status,
                            @Param("priority") String priority,
                            @Param("keyword") String keyword,
                            Pageable pageable);

    /** 到期待提醒：未完成、未推送、提醒时间已到 */
    List<TaskEntity> findByStatusAndRemindSentAndRemindTimeLessThanEqual(String status, String remindSent, Instant now);
}
