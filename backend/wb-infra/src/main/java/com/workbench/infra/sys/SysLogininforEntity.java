package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_logininfor")
public class SysLogininforEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "info_id") public Long infoId;
  @Column(name = "user_name", length = 50) public String userName = "";
  @Column(length = 128) public String ipaddr = "";
  @Column(length = 50) public String browser = "";
  @Column(length = 50) public String os = "";
  @Column(columnDefinition = "bpchar(1)") public String status = "0";
  @Column(length = 255) public String msg = "";
  @Column(name = "login_time") public Instant loginTime;
}
