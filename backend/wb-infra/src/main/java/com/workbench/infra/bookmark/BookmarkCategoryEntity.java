package com.workbench.infra.bookmark;

import jakarta.persistence.*;

/** 网页收藏分类目录（pw_bookmark_category）。 */
@Entity
@Table(name = "pw_bookmark_category")
public class BookmarkCategoryEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Integer id;

    @Column(name = "name", nullable = false, length = 100)
    public String name;

    @Column(name = "sort", nullable = false)
    public Integer sort = 0;

    @Column(name = "create_time", nullable = false)
    public java.time.Instant createTime;

    @Column(name = "update_time", nullable = false)
    public java.time.Instant updateTime;
}
