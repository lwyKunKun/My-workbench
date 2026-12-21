package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_oss")
public class SysOssEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "oss_id") public Long ossId;
  @Column(name = "file_name", length = 255) public String fileName = "";
  @Column(name = "original_name", length = 255) public String originalName = "";
  @Column(name = "file_suffix", length = 20) public String fileSuffix = "";
  @Column(length = 500) public String url = "";
  @Column(length = 100) public String bucket = "";
  public Long size = 0L;
  @Column(name = "content_type", length = 100) public String contentType = "";
  @Column(name = "storage_name", length = 64) public String storageName = "";
  @Column(name = "create_by", length = 64) public String createBy = "";
  @Column(name = "create_time") public Instant createTime;
  @Column(length = 500) public String remark;
}
