package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

/** 模型上新监控单行配置（对应 pw_ai_model_watch_config，固定 id=1） */
@Entity
@Table(name = "pw_ai_model_watch_config")
public class AiModelWatchConfigEntity {
    @Id
    public Integer id = 1;

    @Column(nullable = false, length = 1)
    public String enabled = "1";

    @Column(name = "interval_hours", nullable = false)
    public Integer intervalHours = 6;

    @Column(name = "provider_codes", nullable = false, length = 255)
    public String providerCodes = "";

    @Column(name = "baselined_providers", nullable = false, length = 255)
    public String baselinedProviders = "";

    @Column(name = "webhook_url", nullable = false, length = 512)
    public String webhookUrl = "";

    @Column(name = "webhook_secret", nullable = false, length = 128)
    public String webhookSecret = "";

    @Column(name = "last_check_time")
    public Instant lastCheckTime;

    @Column(name = "last_status", nullable = false, length = 500)
    public String lastStatus = "";

    @Column(name = "update_time")
    public Instant updateTime;
}
