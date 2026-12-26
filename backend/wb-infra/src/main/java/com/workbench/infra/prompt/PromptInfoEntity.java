package com.workbench.infra.prompt;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "prompt_info")
public class PromptInfoEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 128)
    public String title;
    @Column(length = 500)
    public String description;
    @Column(nullable = false, columnDefinition = "text")
    public String content;
    @Column(name = "negative_content", columnDefinition = "text")
    public String negativeContent;
    @Column(name = "category_id")
    public Long categoryId;
    /** 列表回填的分类名（非表字段） */
    @Transient
    public String categoryName;
    @Column(name = "prompt_type", nullable = false, length = 32)
    public String promptType = "text";
    @Column(nullable = false, length = 32)
    public String source = "original";
    /** 0=私有 1=公开 */
    @Column(name = "is_public", columnDefinition = "bpchar(1)")
    public String isPublic = "0";
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    public Integer sort = 0;
    @Column(name = "usage_count")
    public Integer usageCount = 0;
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

    /** 编辑回显/提交的关联数据（非表字段） */
    // 默认为 null 以区分「请求未携带该子表」（保留原数据）与「传了空数组」（清空重建）
    @Transient
    public List<PromptImageEntity> images;
    @Transient
    public List<PromptLinkEntity> links;
}
