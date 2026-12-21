package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.domain.user.User;
import com.workbench.domain.user.UserRepository;
import com.workbench.infra.sys.SysUserEntity;
import com.workbench.infra.sys.SysUserJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 用户管理：sys_user 为主；同步场景 users 表，保证场景壳能登录。 */
@Service
public class SysUserService {
    private final SysUserJpa users;
    private final UserRepository sceneUsers;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public SysUserService(SysUserJpa users, UserRepository sceneUsers) {
        this.users = users;
        this.sceneUsers = sceneUsers;
    }

    public SysUserEntity selectByUserName(String username) {
        return users.findByUserNameAndDelFlag(username, "0").orElse(null);
    }

    public SysUserEntity requireById(Long id) {
        SysUserEntity u = users.findById(id).orElseThrow(() -> new ServiceException("用户不存在"));
        if ("2".equals(u.delFlag)) throw new ServiceException("用户已删除");
        return u;
    }

    public boolean isAdminRemark(SysUserEntity u) {
        if (u == null) return false;
        String r = u.remark == null ? "" : u.remark.toLowerCase();
        return r.contains("admin") || "admin".equalsIgnoreCase(u.userName);
    }

    public TableDataInfo<Map<String, Object>> page(String userName, String status, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<SysUserEntity> page = users.search(
                userName == null ? "" : userName.trim(),
                status == null ? "" : status.trim(),
                PageRequest.of(pn - 1, ps));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysUserEntity u : page.getContent()) {
            rows.add(toVo(u));
        }
        return TableDataInfo.of(rows, page.getTotalElements());
    }

    public Map<String, Object> detail(Long userId) {
        return toVo(requireById(userId));
    }

    @Transactional
    public void insert(String userName, String nickName, String password, String status, String remark) {
        if (!StringUtils.hasText(userName) || !userName.matches("[A-Za-z0-9_-]{2,30}")) {
            throw new ServiceException("用户名须为 2-30 位字母/数字/_/-");
        }
        if (!StringUtils.hasText(password) || password.length() < 6) {
            throw new ServiceException("密码至少 6 位");
        }
        if (users.existsByUserNameAndDelFlag(userName, "0")) {
            throw new ServiceException("用户名已存在");
        }
        String hash = encoder.encode(password);
        SysUserEntity e = new SysUserEntity();
        e.userName = userName.trim();
        e.nickName = StringUtils.hasText(nickName) ? nickName.trim() : e.userName;
        e.password = hash;
        e.status = StringUtils.hasText(status) ? status : Constants.NORMAL;
        e.delFlag = "0";
        e.remark = remark;
        e.createTime = Instant.now();
        users.save(e);

        // 同步场景 users（同名则跳过）
        if (sceneUsers.findByUsername(e.userName).isEmpty()) {
            String role = isAdminRemark(e) ? "admin" : "user";
            sceneUsers.save(new User(null, e.userName, hash, role, e.nickName, Instant.now()));
        }
    }

    @Transactional
    public void update(Long userId, String nickName, String status, String remark) {
        SysUserEntity e = requireById(userId);
        if (StringUtils.hasText(nickName)) e.nickName = nickName.trim();
        if (StringUtils.hasText(status)) e.status = status;
        if (remark != null) e.remark = remark;
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su -> {
            // 场景用户只有 displayName；角色随 remark 变化不强制改，避免误降权
            sceneUsers.save(new User(su.id(), su.username(), su.passwordHash(), su.role(),
                    e.nickName, su.createdAt()));
        });
    }

    @Transactional
    public void deleteByIds(Long[] userIds) {
        if (userIds == null || userIds.length == 0) return;
        Long self = null;
        try { self = SecurityUtils.getLoginUser().getUserId(); } catch (Exception ignored) {}
        for (Long id : userIds) {
            if (self != null && self.equals(id)) {
                throw new ServiceException("不能删除当前登录用户");
            }
            SysUserEntity e = requireById(id);
            if ("admin".equalsIgnoreCase(e.userName)) {
                throw new ServiceException("不能删除内置 admin 账号");
            }
            e.delFlag = "2";
            e.status = Constants.DISABLE;
            users.save(e);
        }
    }

    @Transactional
    public void resetPwd(Long userId, String password) {
        if (!StringUtils.hasText(password) || password.length() < 6) {
            throw new ServiceException("密码至少 6 位");
        }
        SysUserEntity e = requireById(userId);
        String hash = encoder.encode(password);
        e.password = hash;
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su ->
                sceneUsers.save(new User(su.id(), su.username(), hash, su.role(), su.displayName(), su.createdAt())));
    }

    @Transactional
    public void changeStatus(Long userId, String status) {
        if (!Constants.NORMAL.equals(status) && !Constants.DISABLE.equals(status)) {
            throw new ServiceException("状态只能是 0 或 1");
        }
        SysUserEntity e = requireById(userId);
        Long self = null;
        try { self = SecurityUtils.getLoginUser().getUserId(); } catch (Exception ignored) {}
        if (self != null && self.equals(userId) && Constants.DISABLE.equals(status)) {
            throw new ServiceException("不能停用当前登录用户");
        }
        e.status = status;
        users.save(e);
    }

    private static Map<String, Object> toVo(SysUserEntity u) {
        Map<String, Object> m = new HashMap<>();
        m.put("userId", u.userId);
        m.put("userName", u.userName);
        m.put("nickName", u.nickName);
        m.put("status", u.status);
        m.put("remark", u.remark);
        m.put("createTime", u.createTime);
        m.put("admin", "admin".equalsIgnoreCase(u.userName)
                || (u.remark != null && u.remark.toLowerCase().contains("admin")));
        return m;
    }
}
