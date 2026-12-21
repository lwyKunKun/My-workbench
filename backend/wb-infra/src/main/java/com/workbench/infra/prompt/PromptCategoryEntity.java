package com.workbench.infra.prompt;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "prompt_category")
public class PromptCategoryEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 64)
    public String name;
    @Column(length = 128)
    public String icon;
    @Column(length = 255)
    public String description;
    public Integer sort = 0;
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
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
