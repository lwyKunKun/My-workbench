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
    /** 旧版布尔「关闭思考」标记（与 reasoningEffort 同步：none 时为 '1'，其余为 '0'） */
    @Column(name = "disable_thinking", columnDefinition = "bpchar(1)")
    public String disableThinking = "0";
    /** 思考力度：none / low / medium / high；null = 跟随模型默认 */
    @Column(name = "reasoning_effort", length = 16)
    public String reasoningEffort;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
