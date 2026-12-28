package com.workbench.infra.life;

import jakarta.persistence.*;

/**
 * 物业费空文件夹登记：dirPath 为「物业费/」前缀内的相对路径（如 2027、2026/水费）。
 * 有文件的目录由 OSS 对象键推导，不在这里登记；删除仅删登记记录。
 */
@Entity @Table(name = "pw_property_fee_dir")
public class PropertyFeeDirEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  public Integer id;

  @Column(name = "dir_path", nullable = false, length = 200, unique = true)
  public String dirPath;

  @Column(name = "create_time", nullable = false)
  public java.time.Instant createTime;
}
