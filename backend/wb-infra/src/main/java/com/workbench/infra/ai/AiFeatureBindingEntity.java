package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_ai_feature_binding")
public class AiFeatureBindingEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** 功能标识（AiFeature.code） */
    @Column(name = "feature_code", nullable = false, unique = true, length = 64)
    public String featureCode;
    @Column(name = "model_id", nullable = false)
    public Long modelId;
    /** 仅对话功能：开启后请求体发顶层 thinking.type=disabled */
    @Column(name = "disable_thinking", columnDefinition = "bpchar(1)")
    public String disableThinking = "0";
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
