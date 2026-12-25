package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_storage_config")
public class SysStorageConfigEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  @Column(name = "storage_id") public Long storageId;
  @Column(name = "storage_name", nullable = false, length = 64) public String storageName;
  // 字段默认值统一由 StorageService.normalizeAndValidate 处理，避免 JSON 部分更新时被初始值覆盖
  @Column(length = 32) public String provider;
  @Column(length = 255) public String endpoint;
  @Column(length = 64) public String region;
  @Column(name = "bucket_name", length = 100) public String bucketName;
  @Column(name = "public_read") public Boolean publicRead;
  @Column(name = "presign_expire_minutes") public Integer presignExpireMinutes;
  @Column(name = "path_style") public Boolean pathStyle;
  @Column(name = "public_base_url", length = 255) public String publicBaseUrl;
  @Column(name = "object_prefix", length = 128) public String objectPrefix;
  @Column(name = "access_key", length = 255) public String accessKey;
  @Column(name = "secret_key", length = 255) public String secretKey;
  @Column(name = "is_active") public Boolean isActive;
  @Column(length = 500) public String remark;
  @Column(name = "create_by", length = 64) public String createBy;
  @Column(name = "create_time") public Instant createTime;
}
