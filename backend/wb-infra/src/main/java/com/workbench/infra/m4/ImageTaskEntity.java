package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_image_task")
public class ImageTaskEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "user_id", nullable = false)
    public Long userId;
    /** 一次提交多张共享 batch_no */
    @Column(name = "batch_no", nullable = false, length = 32)
    public String batchNo;
    /** 关联 pw_ai_model.id（image 类型） */
    @Column(name = "model_id")
    public Long modelId;
    @Column(name = "provider_code", nullable = false, length = 32)
    public String providerCode;
    @Column(name = "model_key", nullable = false, length = 64)
    public String modelKey;
    @Column(nullable = false, columnDefinition = "text")
    public String prompt;
    @Column(length = 32)
    public String size = "";
    /** pending / processing / completed / failed */
    @Column(nullable = false, length = 16)
    public String status = "pending";
    @Column(name = "oss_id")
    public Long ossId;
    /** 转存后的 OSS 展示地址（/system/oss/raw/{id}） */
    @Column(name = "oss_url", length = 1000)
    public String ossUrl = "";
    /** 供应商返回的原始 URL */
    @Column(name = "remote_url", length = 1000)
    public String remoteUrl = "";
    @Column(name = "error_msg", length = 1000)
    public String errorMsg = "";
    @Column(name = "elapsed_ms")
    public Long elapsedMs;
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
