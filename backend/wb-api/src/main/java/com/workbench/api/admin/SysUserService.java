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
import java.util.regex.Pattern;

/** 用户管理：sys_user 为主；同步场景 users 表，保证场景壳能登录。 */
@Service
public class SysUserService {
    private static final Pattern PHONE = Pattern.compile("^1\\d{10}$");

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

    /** 用户名或手机号查找（登录用） */
    public SysUserEntity selectByLoginAccount(String account) {
        if (!StringUtils.hasText(account)) return null;
        String a = account.trim();
        if (isPhone(a)) {
            return users.findByPhonenumberAndDelFlag(a, "0").orElse(null);
        }
        return users.findByUserNameAndDelFlag(a, "0").orElse(null);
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

    public TableDataInfo<Map<String, Object>> page(String keyword, String status, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<SysUserEntity> page = users.search(
                keyword == null ? "" : keyword.trim(),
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
    public void insert(String userName, String nickName, String phonenumber, String password,
                       String status, String remark) {
        insert(userName, nickName, phonenumber, password, status, remark, "", "0");
    }

    @Transactional
    public void insert(String userName, String nickName, String phonenumber, String password,
                       String status, String remark, String email, String sex) {
        if (!StringUtils.hasText(userName) || !userName.matches("[A-Za-z0-9_-]{2,30}")) {
            throw new ServiceException("用户名须为 2-30 位字母/数字/_/-");
        }
        String phone = normalizePhone(phonenumber);
        if (!StringUtils.hasText(phone)) {
            throw new ServiceException("手机号不能为空");
        }
        if (!isPhone(phone)) {
            throw new ServiceException("手机号须为 11 位且以 1 开头");
        }
        // 初始密码：未填则用手机号后 6 位
        String rawPwd = StringUtils.hasText(password) ? password : phoneTail6(phone);
        if (rawPwd.length() < 6) {
            throw new ServiceException("密码至少 6 位");
        }
        if (users.existsByUserNameAndDelFlag(userName, "0")) {
            throw new ServiceException("用户名已存在");
        }
        if (users.existsByPhonenumberAndDelFlag(phone, "0")) {
            throw new ServiceException("手机号已被占用");
        }
        String hash = encoder.encode(rawPwd);
        SysUserEntity e = new SysUserEntity();
        e.userName = userName.trim();
        e.nickName = StringUtils.hasText(nickName) ? nickName.trim() : e.userName;
        e.phonenumber = phone;
        e.email = cleanEmail(email);
        e.sex = cleanSex(sex);
        e.password = hash;
        e.status = StringUtils.hasText(status) ? status : Constants.NORMAL;
        e.delFlag = "0";
        e.remark = remark;
        e.createTime = Instant.now();
        users.save(e);

        if (sceneUsers.findByUsername(e.userName).isEmpty()) {
            String role = isAdminRemark(e) ? "admin" : "user";
            sceneUsers.save(new User(null, e.userName, hash, role, e.nickName, Instant.now()));
        } else {
            // 软删后重建同名用户：同步新密码/角色/昵称到场景账号，避免场景端仍是被删者的旧密码旧角色
            var su = sceneUsers.findByUsername(e.userName).get();
            String role = isAdminRemark(e) ? "admin" : "user";
            sceneUsers.save(new User(su.id(), su.username(), hash, role, e.nickName, su.createdAt()));
        }
    }

    /**
     * 编辑用户：按请求体出现的字段精确更新（区分「未传」与「传空串清空」）。
     * userName 作为登录账号创建后不可改。
     */
    @Transactional
    public void updateByBody(Long userId, Map<String, Object> body) {
        SysUserEntity e = requireById(userId);

        if (body.containsKey("nickName")) {
            String nick = strObj(body.get("nickName"));
            if (!StringUtils.hasText(nick)) throw new ServiceException("用户昵称不能为空");
            if (nick.trim().length() > 30) throw new ServiceException("昵称长度不能超过 30");
            e.nickName = nick.trim();
        }
        if (body.containsKey("phonenumber") && body.get("phonenumber") != null) {
            String phone = normalizePhone(String.valueOf(body.get("phonenumber")));
            if (StringUtils.hasText(phone)) {
                if (!isPhone(phone)) throw new ServiceException("手机号须为 11 位且以 1 开头");
                if (users.existsOtherByPhonenumber(phone, userId)) throw new ServiceException("手机号已被占用");
                e.phonenumber = phone;
            } else if (StringUtils.hasText(e.phonenumber)) {
                throw new ServiceException("手机号不能为空");
            }
        }
        if (body.containsKey("email")) {
            e.email = cleanEmail(body.get("email") == null ? null : String.valueOf(body.get("email")));
        }
        if (body.containsKey("sex") && body.get("sex") != null) {
            String sex = String.valueOf(body.get("sex"));
            if ("0".equals(sex) || "1".equals(sex) || "2".equals(sex)) e.sex = sex;
        }
        if (body.containsKey("status") && StringUtils.hasText(strObj(body.get("status")))) {
            String status = strObj(body.get("status"));
            if (!Constants.NORMAL.equals(status) && !Constants.DISABLE.equals(status)) {
                throw new ServiceException("状态只能是 0 或 1");
            }
            if (Constants.DISABLE.equals(status)) {
                Long self = null;
                try { self = SecurityUtils.getLoginUser().getUserId(); } catch (Exception ignored) {}
                if (self != null && self.equals(userId)) throw new ServiceException("不能停用当前登录用户");
            }
            e.status = status;
        }
        if (body.containsKey("remark")) {
            String remark = strObj(body.get("remark"));
            if (remark != null && remark.length() > 500) throw new ServiceException("备注长度不能超过 500");
            e.remark = remark;
        }
        e.updateTime = Instant.now();
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su ->
                sceneUsers.save(new User(su.id(), su.username(), su.passwordHash(), su.role(),
                        e.nickName, su.createdAt())));
    }

    private static String strObj(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    /** 个人中心：改自己昵称（同步场景端 displayName） */
    @Transactional
    public void updateSelfNickname(Long userId, String nickName) {
        SysUserEntity e = requireById(userId);
        if (!StringUtils.hasText(nickName)) throw new ServiceException("昵称不能为空");
        nickName = nickName.trim();
        if (nickName.length() > 30) throw new ServiceException("昵称长度不能超过 30");
        e.nickName = nickName;
        e.updateTime = Instant.now();
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su ->
                sceneUsers.save(new User(su.id(), su.username(), su.passwordHash(), su.role(), e.nickName, su.createdAt())));
    }

    /** 个人中心：自助改密（验证旧密码；后台与场景两侧同步生效）。 */
    @Transactional
    public void updateSelfPassword(Long userId, String oldPassword, String newPassword) {
        SysUserEntity e = requireById(userId);
        if (!StringUtils.hasText(oldPassword) || !SecurityUtils.matchesPassword(oldPassword, e.password)) {
            throw new ServiceException("旧密码不正确");
        }
        if (!StringUtils.hasText(newPassword) || newPassword.length() < 6) {
            throw new ServiceException("新密码至少 6 位");
        }
        if (newPassword.length() > 64) throw new ServiceException("新密码过长（最多 64 位）");
        if (encoder.matches(newPassword, e.password)) {
            throw new ServiceException("新密码不能与当前密码相同");
        }
        String hash = encoder.encode(newPassword);
        e.password = hash;
        e.updateTime = Instant.now();
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su ->
                sceneUsers.save(new User(su.id(), su.username(), hash, su.role(), su.displayName(), su.createdAt())));
    }

    private static String cleanEmail(String email) {
        if (email == null) return "";
        String v = email.trim();
        if (v.isEmpty()) return "";
        if (v.length() > 50 || !v.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
            throw new ServiceException("邮箱格式不正确");
        }
        return v;
    }

    private static String cleanSex(String sex) {
        if (sex == null) return "0";
        String v = sex.trim();
        return ("1".equals(v) || "2".equals(v)) ? v : "0";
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

    /**
     * 重置密码：未传 password 时，重置为手机号后 6 位。
     * @return 明文新密码（仅本次返回，便于前端提示）
     */
    @Transactional
    public String resetPwd(Long userId, String password) {
        SysUserEntity e = requireById(userId);
        String raw;
        if (StringUtils.hasText(password)) {
            if (password.length() < 6) throw new ServiceException("密码至少 6 位");
            raw = password;
        } else {
            String phone = normalizePhone(e.phonenumber);
            if (!isPhone(phone)) {
                throw new ServiceException("用户未绑定有效手机号，无法按手机号后 6 位重置，请先完善手机号");
            }
            raw = phoneTail6(phone);
        }
        String hash = encoder.encode(raw);
        e.password = hash;
        users.save(e);
        sceneUsers.findByUsername(e.userName).ifPresent(su ->
                sceneUsers.save(new User(su.id(), su.username(), hash, su.role(), su.displayName(), su.createdAt())));
        return raw;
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

    public static boolean isPhone(String s) {
        return s != null && PHONE.matcher(s).matches();
    }

    public static String normalizePhone(String s) {
        if (s == null) return "";
        return s.trim().replaceAll("\\s+", "");
    }

    public static String phoneTail6(String phone) {
        String p = normalizePhone(phone);
        if (p.length() < 6) return p;
        return p.substring(p.length() - 6);
    }

    private static Map<String, Object> toVo(SysUserEntity u) {
        Map<String, Object> m = new HashMap<>();
        m.put("userId", u.userId);
        m.put("userName", u.userName);
        m.put("nickName", u.nickName);
        m.put("email", u.email == null ? "" : u.email.trim());
        m.put("phonenumber", u.phonenumber == null ? "" : u.phonenumber.trim());
        m.put("sex", u.sex == null || u.sex.isBlank() ? "0" : u.sex.trim());
        m.put("status", u.status == null ? "0" : u.status.trim());
        m.put("remark", u.remark == null ? "" : u.remark);
        m.put("createTime", u.createTime);
        m.put("updateTime", u.updateTime);
        m.put("admin", "admin".equalsIgnoreCase(u.userName)
                || (u.remark != null && u.remark.toLowerCase().contains("admin")));
        return m;
    }
}
