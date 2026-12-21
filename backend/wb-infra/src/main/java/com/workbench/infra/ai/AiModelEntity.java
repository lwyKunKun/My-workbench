package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_ai_model")
public class AiModelEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** 模型类型（chat 对话 / image 绘画 / rerank 重排） */
    @Column(name = "model_type", nullable = false, length = 16)
    public String modelType;
    @Column(name = "provider_code", nullable = false, length = 32)
    public String providerCode;
    /** 厂商模型 ID */
    @Column(name = "model_key", nullable = false, length = 128)
    public String modelKey;
    @Column(name = "display_name", nullable = false, length = 64)
    public String displayName;
    /** 按类型校验的能力参数 JSON */
    @Column(nullable = false, columnDefinition = "text")
    public String spec = "{}";
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    @Column(name = "sort_order")
    public Integer sortOrder = 0;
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
