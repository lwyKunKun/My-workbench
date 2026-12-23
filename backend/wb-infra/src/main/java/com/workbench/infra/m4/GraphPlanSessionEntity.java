package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

/** 图谱规划多轮澄清会话 */
@Entity
@Table(name = "pw_graph_plan_session")
public class GraphPlanSessionEntity {
    public static final String STATUS_NEED_INFO = "NEED_INFO";
    public static final String STATUS_READY = "READY";
    public static final String STATUS_GENERATED = "GENERATED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "user_id", nullable = false)
    public Long userId;
    @Column(nullable = false, length = 160)
    public String title = "";
    /** 用户原始需求 */
    @Column(nullable = false, columnDefinition = "text")
    public String goal;
    /** NEED_INFO / READY / GENERATED */
    @Column(nullable = false, length = 16)
    public String status;
    /** 已提出的追问轮数（0-3；第 3 轮回答后强制 READY） */
    @Column(name = "clarify_round", nullable = false)
    public Integer clarifyRound = 0;
    /** 问答轮次历史（GraphPlanRound JSON 数组） */
    @Column(name = "history_json", nullable = false, columnDefinition = "text")
    public String historyJson = "[]";
    /** READY 后的规划草案 JSON */
    @Column(name = "plan_json", columnDefinition = "text")
    public String planJson;
    @Column(name = "graph_id")
    public Long graphId;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
