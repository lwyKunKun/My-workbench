package com.workbench.infra.ai;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_ai_provider")
public class AiProviderEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    /** 供应商标识（小写字母/数字/中划线） */
    @Column(nullable = false, unique = true, length = 32)
    public String code;
    @Column(name = "display_name", nullable = false, length = 64)
    public String displayName;
    /** 协议（openai-chat / zhipu / volc / minimax / openrouter） */
    @Column(nullable = false, length = 32)
    public String protocol;
    @Column(name = "base_url", nullable = false, length = 512)
    public String baseUrl = "";
    /** 密钥属性路径（如 env:WB_LLM_API_KEY），不存密钥值 */
    @Column(name = "credential_key", nullable = false, length = 128)
    public String credentialKey = "";
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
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
