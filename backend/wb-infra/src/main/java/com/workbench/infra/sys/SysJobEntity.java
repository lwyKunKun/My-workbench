package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_job")
public class SysJobEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "job_id") public Long jobId;
  @Column(name = "job_name", nullable = false, length = 64) public String jobName;
  @Column(name = "job_group", length = 64) public String jobGroup = "DEFAULT";
  @Column(name = "invoke_target", nullable = false, length = 500) public String invokeTarget;
  @Column(name = "cron_expression", nullable = false, length = 255) public String cronExpression;
  @Column(name = "misfire_policy", length = 20) public String misfirePolicy = "3";
  @Column(columnDefinition = "bpchar(1)") public String concurrent = "1";
  /** 0 正常(运行) 1 暂停 */
  @Column(columnDefinition = "bpchar(1)") public String status = "1";
  @Column(name = "create_by", length = 64) public String createBy;
  @Column(name = "create_time") public Instant createTime;
  @Column(name = "update_time") public Instant updateTime;
  @Column(length = 500) public String remark;
}
