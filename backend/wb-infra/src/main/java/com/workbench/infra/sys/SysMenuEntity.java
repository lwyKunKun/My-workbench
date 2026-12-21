package com.workbench.infra.sys;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "sys_menu")
public class SysMenuEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "menu_id")
    public Long menuId;
    @Column(name = "menu_name", nullable = false, length = 50)
    public String menuName;
    @Column(name = "parent_id")
    public Long parentId = 0L;
    @Column(name = "order_num")
    public Integer orderNum = 0;
    @Column(length = 200)
    public String path = "";
    @Column(length = 255)
    public String component;
    @Column(length = 255)
    public String query;
    @Column(name = "route_name", length = 50)
    public String routeName = "";
    @Column(name = "is_frame")
    public Integer isFrame = 1;
    @Column(name = "is_cache")
    public Integer isCache = 0;
    @Column(name = "menu_type", columnDefinition = "bpchar(1)")
    public String menuType = "";
    @Column(columnDefinition = "bpchar(1)")
    public String visible = "0";
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    @Column(length = 100)
    public String perms;
    @Column(length = 100)
    public String icon = "#";
    @Column(name = "create_time")
    public Instant createTime;

    @Transient
    public java.util.List<SysMenuEntity> children = new java.util.ArrayList<>();
}
