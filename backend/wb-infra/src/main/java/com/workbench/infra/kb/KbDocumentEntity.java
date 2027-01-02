package com.workbench.infra.kb;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "kb_document")
public class KbDocumentEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "space_id", nullable = false)
    public Long spaceId;
    /** 文件本体引用 sys_oss.oss_id（纯文本直传时为空） */
    @Column(name = "oss_id")
    public Long ossId;
    @Column(name = "file_name", nullable = false, length = 255)
    public String fileName;
    @Column(name = "file_type", length = 32)
    public String fileType;
    @Column(name = "file_size")
    public Long fileSize;
    /** 文件内容 SHA-256（同空间查重/覆盖更新判断） */
    @Column(name = "file_hash", length = 64)
    public String fileHash;
    @Column(name = "chunk_count", nullable = false)
    public Integer chunkCount = 0;
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    /** pending / processing / completed / failed */
    @Column(name = "ingest_status", nullable = false, length = 16)
    public String ingestStatus = "pending";
    /** 来源：wiki_sync=Wiki 主目录同步 / raw_sync=raw 原文同步 / upload=手动上传 */
    @Column(name = "source_type", nullable = false, length = 16)
    public String sourceType = "upload";
    /** Wiki 相对路径（用于按路径回读重建索引） */
    @Column(name = "source_path", length = 500)
    public String sourcePath;
    /** 来自哪个 Wiki 根 code（upload 为空） */
    @Column(name = "wiki_root_code", length = 32)
    public String wikiRootCode;
    @Column(name = "error_msg", length = 500)
    public String errorMsg;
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
