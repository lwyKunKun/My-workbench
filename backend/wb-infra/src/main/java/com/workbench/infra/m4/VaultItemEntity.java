package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_vault_item")
public class VaultItemEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "user_id", nullable = false)
    public Long userId;
    /** 站点/系统/服务名称（明文） */
    @Column(nullable = false, length = 200)
    public String title;
    @Column(length = 500)
    public String url = "";
    /** 标签，逗号分隔（明文，便于前端搜索） */
    @Column(length = 500)
    public String tags = "";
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
