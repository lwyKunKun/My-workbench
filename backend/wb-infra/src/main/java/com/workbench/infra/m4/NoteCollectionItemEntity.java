package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_note_collection_item")
public class NoteCollectionItemEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "collection_id", nullable = false)
    public Long collectionId;
    @Column(name = "note_id", nullable = false)
    public Long noteId;
    /** 章节别名（空时展示笔记最新标题） */
    @Column(name = "chapter_title", length = 200)
    public String chapterTitle;
    @Column(name = "sort_order", nullable = false)
    public Integer sortOrder = 0;
    @Column(name = "create_time", nullable = false)
    public Instant createTime;
}
