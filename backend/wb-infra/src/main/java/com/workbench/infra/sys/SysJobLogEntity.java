package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_job_log")
public class SysJobLogEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "job_log_id") public Long jobLogId;
  @Column(name = "job_id") public Long jobId;
  @Column(name = "job_name", nullable = false, length = 64) public String jobName;
  @Column(name = "job_group", length = 64) public String jobGroup = "";
  @Column(name = "invoke_target", length = 500) public String invokeTarget = "";
  @Column(name = "job_message", length = 500) public String jobMessage = "";
  @Column(columnDefinition = "bpchar(1)") public String status = "0";
  @Column(name = "exception_info", length = 2000) public String exceptionInfo = "";
  @Column(name = "start_time") public Instant startTime;
  @Column(name = "stop_time") public Instant stopTime;
}
