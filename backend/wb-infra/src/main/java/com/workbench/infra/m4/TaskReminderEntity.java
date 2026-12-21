package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_task_reminder")
public class TaskReminderEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "task_id", nullable = false)
    public Long taskId;
    @Column(name = "user_id", nullable = false)
    public Long userId;
    @Column(length = 200)
    public String title = "";
    @Column(length = 500)
    public String content = "";
    @Column(name = "read_flag", columnDefinition = "bpchar(1)")
    public String readFlag = "0";
    @Column(name = "read_time")
    public Instant readTime;
    @Column(name = "create_time")
    public Instant createTime;
}
