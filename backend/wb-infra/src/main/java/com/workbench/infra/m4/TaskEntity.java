package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_task")
public class TaskEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long userId;
    @Column(nullable = false, length = 200)
    public String title;
    /** 备注（Markdown） */
    @Column(columnDefinition = "text")
    public String content;
    /** 0 未完成 / 1 已完成 */
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    /** 0 高 / 1 中 / 2 低 */
    @Column(columnDefinition = "bpchar(1)")
    public String priority = "1";
    @Column(name = "due_time")
    public Instant dueTime;
    @Column(name = "remind_time")
    public Instant remindTime;
    @Column(name = "remind_sent", columnDefinition = "bpchar(1)")
    public String remindSent = "0";
    @Column(name = "completed_time")
    public Instant completedTime;
    @Column(name = "rel_type", length = 32)
    public String relType = "";
    @Column(name = "rel_id")
    public Long relId;
    /** 标签，逗号分隔 */
    @Column(length = 500)
    public String tags = "";
    @Column(length = 500)
    public String remark;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
