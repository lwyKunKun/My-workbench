package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * 个人中心：登录用户自助改昵称/改密（无需 system:user 权限，仅登录即可改自己）。
 * 改密后台与场景两侧同步生效；旧密码验证失败拒绝。
 */
@RestController
@RequestMapping("/system/profile")
public class AdminProfileController {

    private final SysUserService users;

    public AdminProfileController(SysUserService users) {
        this.users = users;
    }

    private Long selfId() {
        Long id = SecurityUtils.getLoginUser().getUserId();
        if (id == null) throw new ServiceException("未登录");
        return id;
    }

    /** 改自己昵称：body = {nickName} */
    @Log(title = "个人中心", businessType = "UPDATE")
    @org.springframework.web.bind.annotation.PutMapping
    public R<Void> updateNickname(@RequestBody Map<String, Object> body) {
        if (body == null) throw new ServiceException("请求体不能为空");
        Object nick = body.get("nickName");
        users.updateSelfNickname(selfId(), nick == null ? null : String.valueOf(nick));
        return R.ok();
    }

    /** 改自己密码：body = {oldPassword, newPassword} */
    @Log(title = "个人中心", businessType = "UPDATE")
    @PutMapping("/password")
    public R<Void> updatePassword(@RequestBody Map<String, Object> body) {
        if (body == null) throw new ServiceException("请求体不能为空");
        Object oldPwd = body.get("oldPassword");
        Object newPwd = body.get("newPassword");
        users.updateSelfPassword(selfId(),
                oldPwd == null ? null : String.valueOf(oldPwd),
                newPwd == null ? null : String.valueOf(newPwd));
        return R.ok();
    }
}
