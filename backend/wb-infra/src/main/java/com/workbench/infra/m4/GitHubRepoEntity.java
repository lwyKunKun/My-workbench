package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_github_repo")
public class GitHubRepoEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(length = 100)
    public String owner = "";
    @Column(name = "repo_name", length = 150)
    public String repoName = "";
    @Column(name = "repo_url", nullable = false, length = 500)
    public String repoUrl;
    @Column(nullable = false, length = 200)
    public String title;
    @Column(length = 1000)
    public String description = "";
    @Column(length = 50)
    public String language = "";
    public Integer stars = 0;
    /** 标签，逗号分隔 */
    @Column(length = 500)
    public String tags = "";
    /** README 正文（Markdown，供 KB 同步） */
    @Column(name = "readme_content", nullable = false, columnDefinition = "text")
    public String readmeContent = "";
    /** 是否同步知识库（1 是 0 否；索引动作后续接 KB 管线） */
    @Column(name = "sync_rag", columnDefinition = "bpchar(1)")
    public String syncRag = "1";
    @Column(name = "kb_space_id")
    public Long kbSpaceId;
    @Column(name = "kb_document_id")
    public Long kbDocumentId;
    @Column(name = "rag_status", length = 16)
    public String ragStatus = "";
    @Column(name = "rag_error", length = 500)
    public String ragError;
    /** 是否纳入作者更新自动巡检（1 是 0 否）；新增默认不监控，由列表开关再打开 */
    @Column(name = "watch_enabled", columnDefinition = "bpchar(1)")
    public String watchEnabled = "0";
    /** 订阅事件类型，逗号分隔（commit / release） */
    @Column(name = "watch_events", length = 32)
    public String watchEvents = "commit,release";
    /** 是否已完成首次静默基线（1 是 0 否） */
    @Column(name = "baseline_done", columnDefinition = "bpchar(1)")
    public String baselineDone = "0";
    @Column(name = "last_commit_sha", length = 64)
    public String lastCommitSha = "";
    @Column(name = "last_commit_message", length = 500)
    public String lastCommitMessage = "";
    @Column(name = "last_commit_at")
    public Instant lastCommitAt;
    @Column(name = "last_commit_url", length = 500)
    public String lastCommitUrl = "";
    @Column(name = "last_release_tag", length = 128)
    public String lastReleaseTag = "";
    @Column(name = "last_release_name", length = 255)
    public String lastReleaseName = "";
    @Column(name = "last_release_url", length = 500)
    public String lastReleaseUrl = "";
    @Column(name = "etag_commits", length = 255)
    public String etagCommits = "";
    @Column(name = "etag_releases", length = 255)
    public String etagReleases = "";
    @Column(name = "sort_order")
    public Integer sortOrder = 0;
    @Column(length = 500)
    public String remark;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_by", length = 64)
    public String updateBy;
    @Column(name = "update_time")
    public Instant updateTime;
}
