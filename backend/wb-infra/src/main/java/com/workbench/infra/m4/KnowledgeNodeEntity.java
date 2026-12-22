package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_knowledge_node")
public class KnowledgeNodeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "graph_id", nullable = false)
    public Long graphId;
    /** 父节点 id（MAIN 根节点为 null） */
    @Column(name = "parent_id")
    public Long parentId;
    /** MAIN 根节点 / BRANCH 分支 */
    @Column(name = "node_type", nullable = false, length = 16)
    public String nodeType = "BRANCH";
    @Column(name = "badge_text", length = 32)
    public String badgeText = "";
    @Column(length = 64)
    public String category = "";
    @Column(nullable = false, length = 160)
    public String title;
    @Column(length = 500)
    public String summary = "";
    @Column(columnDefinition = "text")
    public String content;
    @Column(length = 500)
    public String tags = "";
    @Column(name = "sort_order", nullable = false)
    public Integer sortOrder = 0;
    @Column(columnDefinition = "bpchar(1)")
    public String highlighted = "0";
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
