package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_vault_account")
public class VaultAccountEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "item_id", nullable = false)
    public Long itemId;
    /** PASSWORD 账号密码 / SECRET_KEY 单密钥 */
    @Column(name = "entry_type", nullable = false, length = 16)
    public String entryType = "PASSWORD";
    /** 角色/用途说明（明文） */
    @Column(name = "role_label", length = 100)
    public String roleLabel = "";
    /** 账号密文（Base64；SECRET_KEY 模式为 null） */
    @Column(name = "encrypted_username", columnDefinition = "text")
    public String encryptedUsername;
    /** 密码或密钥密文（Base64，含 Poly1305 认证标签） */
    @Column(name = "encrypted_secret", nullable = false, columnDefinition = "text")
    public String encryptedSecret;
    /** 备注密文（Base64，可选） */
    @Column(name = "encrypted_note", columnDefinition = "text")
    public String encryptedNote;
    /** 记录随机向量（24 字节 Base64） */
    @Column(nullable = false, length = 64)
    public String nonce;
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
