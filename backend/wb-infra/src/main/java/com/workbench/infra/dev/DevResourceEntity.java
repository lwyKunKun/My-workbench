package com.workbench.infra.dev;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "dev_resource")
public class DevResourceEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 128)
    public String name;
    /** 类型（字典 ai_tool） */
    @Column(name = "resource_type", nullable = false, length = 64)
    public String resourceType;
    @Column(length = 500)
    public String intro;
    /** 地址（仓库/链接/命令均可） */
    @Column(nullable = false, length = 1024)
    public String address;
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    public Integer sort = 0;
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
