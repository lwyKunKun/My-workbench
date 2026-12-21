package com.workbench.infra.prompt;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "prompt_link")
public class PromptLinkEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "prompt_id", nullable = false)
    public Long promptId;
    @Column(nullable = false, length = 128)
    public String title;
    @Column(nullable = false, length = 1024)
    public String url;
    @Column(length = 500)
    public String description;
    public Integer sort = 0;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
}
