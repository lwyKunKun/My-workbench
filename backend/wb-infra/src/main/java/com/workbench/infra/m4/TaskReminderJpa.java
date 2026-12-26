package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TaskReminderJpa extends JpaRepository<TaskReminderEntity, Long> {
    List<TaskReminderEntity> findByUserIdOrderByCreateTimeDesc(Long userId);

    List<TaskReminderEntity> findByUserIdAndReadFlagOrderByCreateTimeDesc(Long userId, String readFlag);

    long countByUserIdAndReadFlag(Long userId, String readFlag);

    void deleteByTaskId(Long taskId);
}
