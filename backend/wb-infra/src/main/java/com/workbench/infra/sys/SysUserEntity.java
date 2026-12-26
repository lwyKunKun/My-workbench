package com.workbench.infra.sys;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "sys_user")
public class SysUserEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    public Long userId;
    @Column(name = "user_name", nullable = false, unique = true, length = 30)
    public String userName;
    @Column(name = "nick_name", nullable = false, length = 30)
    public String nickName;
    /** 手机号，11 位；可用于登录 */
    @Column(name = "email", length = 50)
    public String email = "";
    @Column(name = "phonenumber", length = 11)
    public String phonenumber = "";
    @Column(name = "sex", columnDefinition = "bpchar(1)")
    public String sex = "0";
    @Column(length = 100)
    public String password;
    @Column(columnDefinition = "bpchar(1)")
    public String status = "0";
    @Column(name = "del_flag", columnDefinition = "bpchar(1)")
    public String delFlag = "0";
    @Column(length = 500)
    public String remark;
    @Column(name = "create_time")
    public Instant createTime;
    @Column(name = "update_time")
    public Instant updateTime;
}
