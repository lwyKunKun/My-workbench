package com.workbench.infra.dev;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "dev_template")
public class DevTemplateEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 128)
    public String title;
    @Column(length = 500)
    public String intro;
    /** 详情（Markdown） */
    @Column(nullable = false, columnDefinition = "text")
    public String content;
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
