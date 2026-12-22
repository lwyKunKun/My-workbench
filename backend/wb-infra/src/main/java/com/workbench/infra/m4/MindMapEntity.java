package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_mind_map")
public class MindMapEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 200)
    public String title;
    @Column(length = 500)
    public String summary = "";
    @Column(length = 500)
    public String tags = "";
    /** mind-elixir MindElixirData JSON 文本 */
    @Column(name = "map_data", nullable = false, columnDefinition = "text")
    public String mapData;
    @Column(name = "node_count", nullable = false)
    public Integer nodeCount = 0;
    /** 同步知识库（1 开；索引动作后续接 KB 管线） */
    @Column(name = "sync_rag", columnDefinition = "bpchar(1)")
    public String syncRag = "0";
    @Column(name = "kb_space_id")
    public Long kbSpaceId;
    @Column(name = "kb_document_id")
    public Long kbDocumentId;
    @Column(name = "rag_status", length = 16)
    public String ragStatus = "";
    @Column(name = "rag_error", length = 500)
    public String ragError;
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
