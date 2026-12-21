package com.workbench.infra.sys;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "sys_dict_data")
public class SysDictDataEntity {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(name = "dict_type", nullable = false, length = 64) public String dictType;
  @Column(name = "dict_label", nullable = false, length = 128) public String dictLabel;
  @Column(name = "dict_value", nullable = false, length = 128) public String dictValue;
  public Integer sort = 0;
  @Column(columnDefinition = "bpchar(1)") public String status = "0";
  @Column(length = 500) public String remark;
  @Column(name = "create_by", length = 64) public String createBy;
  @Column(name = "create_time") public Instant createTime;
}
