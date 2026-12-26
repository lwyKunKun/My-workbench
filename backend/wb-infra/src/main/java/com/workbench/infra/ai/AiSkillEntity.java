package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_ai_skill")
public class AiSkillEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** Skill 唯一名称（小写字母/数字/下划线/中划线） */
    @Column(nullable = false, length = 64)
    public String name;
    /** 简短用途与触发条件，用于注入 System Prompt 目录 */
    @Column(nullable = false, length = 500)
    public String description = "";
    /** Skill 完整 Markdown 正文，仅在模型调用 load_skill 后加载 */
    @Column(nullable = false, columnDefinition = "text")
    public String content;
    @Column(nullable = false)
    public Boolean enabled = true;
    @Column(name = "sort_order", nullable = false)
    public Integer sortOrder = 0;
    /** 是否参与主对话自动触发目录；false 时仅供功能按钮按名称读取 */
    @Column(name = "auto_trigger", nullable = false)
    public Boolean autoTrigger = true;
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
