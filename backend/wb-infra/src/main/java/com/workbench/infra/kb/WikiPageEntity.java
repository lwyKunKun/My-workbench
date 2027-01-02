package com.workbench.infra.kb;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_wiki_page")
public class WikiPageEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** Wiki 根 code（逻辑分组） */
    @Column(name = "root_code", nullable = false, length = 32)
    public String rootCode;
    /** 逻辑路径（含 .md，如 index.md、personal-growth/concepts/Foo.md） */
    @Column(nullable = false, length = 500)
    public String path;
    @Column(length = 200)
    public String title;
    /** Markdown 正文（真源） */
    @Column(nullable = false, columnDefinition = "text")
    public String content;
    /** 来源：compile/draft/promote/manual/seed */
    @Column(nullable = false, length = 16)
    public String source = "manual";
    /** 内容 SHA-256（同步增量判断） */
    @Column(name = "content_hash", length = 64)
    public String contentHash;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
