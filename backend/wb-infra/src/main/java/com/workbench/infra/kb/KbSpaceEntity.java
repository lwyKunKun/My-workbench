package com.workbench.infra.kb;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "kb_space")
public class KbSpaceEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 64)
    public String name;
    @Column(length = 500)
    public String description;
    /** Embedding 模型快照（换模型需重建索引） */
    @Column(name = "embedding_model", nullable = false, length = 64)
    public String embeddingModel = "text-embedding-v4";
    /** 向量维度快照（与 vector_store 列一致） */
    @Column(nullable = false)
    public Integer dimension = 1024;
    @Column(name = "chunk_size")
    public Integer chunkSize = 800;
    @Column(name = "chunk_overlap")
    public Integer chunkOverlap = 100;
    @Column(name = "top_k")
    public Integer topK = 5;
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
