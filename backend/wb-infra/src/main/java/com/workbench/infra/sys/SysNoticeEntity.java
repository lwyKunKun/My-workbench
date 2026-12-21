package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_notice")
public class SysNoticeEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "notice_id") public Long noticeId;
  @Column(name = "notice_title", nullable = false, length = 100) public String noticeTitle;
  @Column(name = "notice_type", columnDefinition = "bpchar(1)") public String noticeType = "1";
  @Column(name = "notice_content", columnDefinition = "text") public String noticeContent = "";
  @Column(columnDefinition = "bpchar(1)") public String status = "0";
  @Column(name = "create_by", length = 64) public String createBy;
  @Column(name = "create_time") public Instant createTime;
  @Column(length = 500) public String remark;
}
