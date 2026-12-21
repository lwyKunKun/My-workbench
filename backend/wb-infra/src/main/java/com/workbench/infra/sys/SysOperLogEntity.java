package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_oper_log")
public class SysOperLogEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "oper_id") public Long operId;
  @Column(length = 50) public String title = "";
  @Column(name = "business_type", length = 20) public String businessType = "OTHER";
  @Column(length = 200) public String method = "";
  @Column(name = "request_method", length = 10) public String requestMethod = "";
  @Column(name = "operator_type", length = 20) public String operatorType = "MANAGE";
  @Column(name = "oper_name", length = 50) public String operName = "";
  @Column(name = "oper_url", length = 255) public String operUrl = "";
  @Column(name = "oper_ip", length = 128) public String operIp = "";
  @Column(name = "oper_param", columnDefinition = "text") public String operParam = "";
  @Column(name = "json_result", columnDefinition = "text") public String jsonResult = "";
  @Column(columnDefinition = "bpchar(1)") public String status = "0";
  @Column(name = "error_msg", length = 2000) public String errorMsg = "";
  @Column(name = "cost_time") public Long costTime = 0L;
  @Column(name = "oper_time") public Instant operTime;
}
