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
          and (:unfinishedOnly = false or t.status <> '2')
        order by t.priority asc, t.dueTime asc nulls last, t.id desc
        """)
    Page<TaskEntity> search(@Param("userId") Long userId,
                            @Param("status") String status,
                            @Param("priority") String priority,
                            @Param("keyword") String keyword,
                            @Param("unfinishedOnly") boolean unfinishedOnly,
                            Pageable pageable);

    /**
     * 今日/逾期范围查询：dueBefore 必填（Instant 非空时按属性类型正常绑定，
     * 避免 null Instant 参数在 PG 侧类型推断失败）；无截止时间的任务不进范围
     */
    @Query("""
        select t from TaskEntity t
        where (:userId is null or t.userId = :userId)
          and (:status is null or :status = '' or t.status = :status)
          and (:priority is null or :priority = '' or t.priority = :priority)
          and (:keyword is null or :keyword = ''
               or lower(t.title) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(t.tags) like lower(concat('%', cast(:keyword as string), '%')))
          and t.status <> '2'
          and t.dueTime is not null
          and t.dueTime < :dueBefore
        order by t.priority asc, t.dueTime asc nulls last, t.id desc
        """)
    Page<TaskEntity> searchDueBefore(@Param("userId") Long userId,
                                     @Param("status") String status,
                                     @Param("priority") String priority,
                                     @Param("keyword") String keyword,
                                     @Param("dueBefore") java.time.Instant dueBefore,
                                     Pageable pageable);

    @Query("select t from TaskEntity t where t.status <> '2' and t.remindSent = '0' and t.remindTime <= :now")
    List<TaskEntity> findDueReminders(@Param("now") Instant now);

    /** 到期待提醒：未完成、未推送、提醒时间已到 */
    List<TaskEntity> findByStatusAndRemindSentAndRemindTimeLessThanEqual(String status, String remindSent, Instant now);

    /** 场景待办面板：某用户的全部未完成任务 */
    List<TaskEntity> findByUserIdAndStatusNotOrderByPriorityAscIdDesc(Long userId, String status);

    /** 场景待办面板：某用户近 N 天完成的任务 */
    List<TaskEntity> findByUserIdAndStatusAndCompletedTimeAfterOrderByCompletedTimeDesc(Long userId, String status, Instant after);
}
