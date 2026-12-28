package com.workbench.infra.life;

import jakarta.persistence.*;

/**
 * 阅读书架书条目（pw_book）：数据库为唯一真源。
 * sourcePath 记录从 Obsidian 导入时的来源文件名（用于幂等防重复），手动新增为空。
 */
@Entity @Table(name = "pw_book")
public class BookEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Integer id;

  @Column(name = "title", nullable = false, length = 200)
  public String title;

  @Column(name = "author", nullable = false, length = 200)
  public String author = "";

  @Column(name = "status", nullable = false, length = 16)
  public String status = "想读";

  @Column(name = "total_page", nullable = false)
  public Integer totalPage = 0;

  @Column(name = "current_page", nullable = false)
  public Integer currentPage = 0;

  @Column(name = "start_date")
  public java.time.LocalDate startDate;

  @Column(name = "end_date")
  public java.time.LocalDate endDate;

  @Column(name = "cover", nullable = false, length = 1000)
  public String cover = "";

  @Column(name = "tags", nullable = false, length = 500)
  public String tags = "";

  @Column(name = "source_path", length = 300)
  public String sourcePath;

  @Column(name = "create_time", nullable = false)
  public java.time.Instant createTime;

  @Column(name = "update_time", nullable = false)
  public java.time.Instant updateTime;
}
