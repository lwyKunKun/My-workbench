package com.workbench.infra.m4;

import jakarta.persistence.*;

/** A股数据看板 · 上游端点移植台账（上游函数 ↔ Java 文件映射）。 */
@Entity
@Table(name = "pw_stock_datasource_endpoint")
public class StockDatasourceEndpointEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Integer id;
    @Column(name = "func_name", nullable = false, length = 64)
    public String funcName;
    @Column(name = "skill_section", length = 16)
    public String skillSection = "";
    @Column(name = "java_file", length = 64)
    public String javaFile = "";
    @Column(name = "java_method", length = 64)
    public String javaMethod = "";
    @Column(length = 128)
    public String title = "";
    @Column(columnDefinition = "bpchar(1)")
    public String followed = "1";
    @Column(name = "ported_version", length = 32)
    public String portedVersion = "";
}
