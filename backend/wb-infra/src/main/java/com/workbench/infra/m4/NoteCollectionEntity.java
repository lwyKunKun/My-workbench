package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_note_collection")
public class NoteCollectionEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false, length = 120)
    public String title;
    @Column(nullable = false, length = 500)
    public String description = "";
    /** 封面低饱和语义色 token（sand/clay/olive/stone/ash/amber） */
    @Column(name = "cover_color", nullable = false, length = 32)
    public String coverColor = "sand";
    @Column(name = "sort_order", nullable = false)
    public Integer sortOrder = 0;
    @Column(name = "create_time", nullable = false)
    public Instant createTime;
    @Column(name = "update_time", nullable = false)
    public Instant updateTime;
    /** 逻辑删除（0 正常 / 1 删除） */
    @Column(nullable = false, columnDefinition = "bpchar(1)")
    public String deleted = "0";
}
