package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_vault_meta")
public class VaultMetaEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "user_id", nullable = false, unique = true)
    public Long userId;
    /** PBKDF2 盐（前端生成，明文存储） */
    @Column(name = "kdf_salt", nullable = false, length = 64)
    public String kdfSalt;
    /** 主密钥加密固定校验文本的密文（Base64） */
    @Column(name = "verify_cipher", nullable = false, columnDefinition = "text")
    public String verifyCipher;
    @Column(name = "verify_nonce", nullable = false, length = 64)
    public String verifyNonce;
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
