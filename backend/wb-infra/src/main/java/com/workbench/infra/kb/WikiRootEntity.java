package com.workbench.infra.kb;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_wiki_root")
public class WikiRootEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** 稳定键：personal / investing / ... */
    @Column(nullable = false, length = 32)
    public String code;
    @Column(nullable = false, length = 64)
    public String name;
    /** 磁盘根路径，支持 ~ */
    @Column(name = "root_path", nullable = false, length = 500)
    public String rootPath;
    /** 对应 kb_space.name */
    @Column(name = "space_name", nullable = false, length = 64)
    public String spaceName;
    @Column(name = "sort_order", nullable = false)
    public Integer sortOrder = 0;
    /** 0 启用 / 1 停用（对齐系统 status 习惯） */
    @Column(nullable = false, columnDefinition = "bpchar(1)")
    public String enabled = "0";
    @Column(name = "is_default", nullable = false)
    public Boolean isDefault = false;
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
