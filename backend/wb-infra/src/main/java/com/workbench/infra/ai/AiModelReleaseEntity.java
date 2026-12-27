package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

/** 供应商新模型发现记录（对应 pw_ai_model_release） */
@Entity
@Table(name = "pw_ai_model_release")
public class AiModelReleaseEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(name = "provider_code", nullable = false, length = 32)
    public String providerCode;

    @Column(name = "model_key", nullable = false, length = 128)
    public String modelKey;

    @Column(name = "display_name", nullable = false, length = 128)
    public String displayName = "";

    @Column(name = "context_length")
    public Integer contextLength;

    @Column(name = "ability_summary", nullable = false, length = 255)
    public String abilitySummary = "";

    /** baseline / new / imported / ignored */
    @Column(nullable = false, length = 16)
    public String status = "new";

    /** 0=未读，1=已读（VARCHAR 存储避免 bpchar 补空格） */
    @Column(name = "read_flag", nullable = false, length = 1)
    public String readFlag = "1";

    @Column(name = "first_seen_at", nullable = false)
    public Instant firstSeenAt = Instant.now();

    @Column(name = "read_at")
    public Instant readAt;
}
