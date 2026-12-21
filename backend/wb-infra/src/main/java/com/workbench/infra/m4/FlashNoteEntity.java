package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_flash_note")
public class FlashNoteEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** Markdown 原文（含 #标签 与 [[note:{id}|{title}]] 双链） */
    @Column(nullable = false, columnDefinition = "text")
    public String content;
    @Column(length = 200)
    public String title;
    /** FLASH 闪念 / NOTE 笔记 */
    @Column(name = "note_type", nullable = false, length = 16)
    public String noteType = "FLASH";
    @Column(length = 500)
    public String tags = "";
    @Column(columnDefinition = "bpchar(1)")
    public String pinned = "0";
    @Column(name = "kb_space_id")
    public Long kbSpaceId;
    @Column(name = "kb_document_id")
    public Long kbDocumentId;
    @Column(name = "rag_sync", columnDefinition = "bpchar(1)")
    public String ragSync = "1";
    @Column(name = "rag_status", length = 16)
    public String ragStatus = "pending";
    @Column(name = "rag_error", length = 500)
    public String ragError;
    @Column(length = 16)
    public String source = "manual";
    @Column(name = "source_ref", length = 100)
    public String sourceRef;
    @Column(name = "link_previews", columnDefinition = "text")
    public String linkPreviews;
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
