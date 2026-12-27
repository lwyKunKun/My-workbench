package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_github_watch_config")
public class GitHubWatchConfigEntity {
    @Id
    public Integer id = 1;
    @Column(columnDefinition = "bpchar(1)")
    public String enabled = "1";
    @Column(name = "interval_minutes")
    public Integer intervalMinutes = 10;
    @Column(name = "github_token", length = 255)
    public String githubToken = "";
    @Column(name = "webhook_url", length = 512)
    public String webhookUrl = "";
    @Column(name = "webhook_secret", length = 128)
    public String webhookSecret = "";
    @Column(name = "last_check_time")
    public Instant lastCheckTime;
    @Column(name = "last_status", length = 500)
    public String lastStatus = "";
    @Column(name = "update_time")
    public Instant updateTime;
}
