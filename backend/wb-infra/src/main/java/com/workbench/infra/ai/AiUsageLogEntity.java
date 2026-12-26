package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

/** AI 调用 token 用量记录（每次调用一条；今日面板按 stat_date 全局聚合） */
@Entity
@Table(name = "pw_ai_usage_log")
public class AiUsageLogEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** 功能码（kb_chat_answer / kb_query_rewrite / flash_merge / image_generate / embedding_query 等） */
    @Column(name = "feature_code", nullable = false, length = 50)
    public String featureCode;
    /** 模型库条目 id（pw_ai_model；向量调用不在模型中心，记 NULL） */
    @Column(name = "model_id")
    public Long modelId;
    /** 模型名快照（展示名或厂商 model key） */
    @Column(name = "model_name", nullable = false, length = 128)
    public String modelName = "";
    @Column(name = "provider_code", nullable = false, length = 50)
    public String providerCode = "";
    /** 触发用户 id（系统级调用为 NULL） */
    @Column(name = "user_id")
    public Long userId;
    @Column(name = "prompt_tokens", nullable = false)
    public Long promptTokens = 0L;
    @Column(name = "completion_tokens", nullable = false)
    public Long completionTokens = 0L;
    @Column(name = "total_tokens", nullable = false)
    public Long totalTokens = 0L;
    @Column(name = "call_count", nullable = false)
    public Integer callCount = 1;
    @Column(name = "duration_ms")
    public Long durationMs;
    /** 统计日期（写入时取当日，按日聚合免函数可直接走索引） */
    @Column(name = "stat_date", nullable = false)
    public LocalDate statDate;
    @Column(name = "remark", length = 500)
    public String remark;
    @Column(name = "create_by", length = 64)
    public String createBy = "";
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy = "";
    @Column(name = "update_time")
    public Instant updateTime;
}
