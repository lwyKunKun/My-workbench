package com.workbench.infra.bookmark;

import jakarta.persistence.*;

/** 网页收藏条目（pw_bookmark）：数据库为唯一真源，categoryId 为空表示未分类。 */
@Entity
@Table(name = "pw_bookmark")
public class BookmarkEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Integer id;

    @Column(name = "category_id")
    public Integer categoryId;

    @Column(name = "title", nullable = false, length = 300)
    public String title;

    /** 中文译名（展示在原标题下方）；空表示无需翻译或尚未翻译 */
    @Column(name = "translated_title", nullable = false, length = 300)
    public String translatedTitle = "";

    @Column(name = "url", nullable = false, length = 2000)
    public String url;

    @Column(name = "favicon", nullable = false, length = 2000)
    public String favicon = "";

    @Column(name = "description", nullable = false, length = 1000)
    public String description = "";

    /** 备注中文译名（展示在原描述下方）；空表示无需翻译或尚未翻译 */
    @Column(name = "translated_description", nullable = false, length = 1000)
    public String translatedDescription = "";

    @Column(name = "tags", nullable = false, length = 500)
    public String tags = "";

    @Column(name = "pinned", nullable = false)
    public Boolean pinned = false;

    @Column(name = "open_count", nullable = false)
    public Integer openCount = 0;

    @Column(name = "last_open_time")
    public java.time.Instant lastOpenTime;

    @Column(name = "create_time", nullable = false)
    public java.time.Instant createTime;

    @Column(name = "update_time", nullable = false)
    public java.time.Instant updateTime;
}
