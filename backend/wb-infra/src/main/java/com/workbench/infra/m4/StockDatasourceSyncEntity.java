package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

/** A股数据看板 · 上游数据源同步状态（单行，id 恒为 1）。 */
@Entity
@Table(name = "pw_stock_datasource_sync")
public class StockDatasourceSyncEntity {
    @Id
    public Integer id = 1;
    @Column(name = "base_sha", length = 40)
    public String baseSha = "";
    @Column(name = "base_version", length = 32)
    public String baseVersion = "";
    @Column(name = "last_seen_sha", length = 40)
    public String lastSeenSha = "";
    @Column(name = "last_seen_version", length = 32)
    public String lastSeenVersion = "";
    @Column(name = "last_check_time")
    public Instant lastCheckTime;
    @Column(name = "last_status", length = 500)
    public String lastStatus = "";
    @Column(name = "update_time")
    public Instant updateTime;
}
