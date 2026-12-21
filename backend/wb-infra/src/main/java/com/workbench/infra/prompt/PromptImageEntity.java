package com.workbench.infra.prompt;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "prompt_image")
public class PromptImageEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "prompt_id", nullable = false)
    public Long promptId;
    @Column(name = "oss_id")
    public Long ossId;
    @Column(name = "image_url", nullable = false, length = 512)
    public String imageUrl;
    @Column(name = "image_name", length = 255)
    public String imageName;
    public Integer sort = 0;
    @Column(name = "create_by", length = 64)
    public String createBy;
    @Column(name = "create_time")
    public Instant createTime;
}
