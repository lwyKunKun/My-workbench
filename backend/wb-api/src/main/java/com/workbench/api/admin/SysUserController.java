package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.Map;

/**
 * 用户管理 —— 路径对齐 personal-work：/system/user/**
 */
@RestController
@RequestMapping("/system/user")
public class SysUserController {

    private final SysUserService users;

    public SysUserController(SysUserService users) {
        this.users = users;
    }

    @GetMapping("/list")
    public TableDataInfo<Map<String, Object>> list(
            @RequestParam(required = false) String userName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        requireLogin();
        return users.page(userName, status, pageNum, pageSize);
    }

    @GetMapping("/{userId}")
    public R<Map<String, Object>> getInfo(@PathVariable Long userId) {
        requireLogin();
        return R.ok(users.detail(userId));
    }

    @Log(title = "用户管理", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody Map<String, String> body) {
        requireLogin();
        users.insert(
                body.get("userName"),
                body.get("nickName"),
                body.get("password"),
                body.get("status"),
                body.get("remark"));
        return R.ok();
    }

    @Log(title = "用户管理", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody Map<String, Object> body) {
        requireLogin();
        Long userId = toLong(body.get("userId"));
        if (userId == null) throw new ServiceException("userId 必填");
        users.update(
                userId,
                str(body.get("nickName")),
                str(body.get("status")),
                str(body.get("remark")));
        return R.ok();
    }

    @Log(title = "用户管理", businessType = "DELETE")
    @DeleteMapping("/{userIds}")
    public R<Void> remove(@PathVariable String userIds) {
        requireLogin();
        Long[] ids = Arrays.stream(userIds.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(Long::valueOf)
                .toArray(Long[]::new);
        users.deleteByIds(ids);
        return R.ok();
    }

    @PutMapping("/resetPwd")
    public R<Void> resetPwd(@RequestBody Map<String, Object> body) {
        requireLogin();
        Long userId = toLong(body.get("userId"));
        String password = str(body.get("password"));
        if (userId == null) throw new ServiceException("userId 必填");
        users.resetPwd(userId, password);
        return R.ok();
    }

    @PutMapping("/changeStatus")
    public R<Void> changeStatus(@RequestBody Map<String, Object> body) {
        requireLogin();
        Long userId = toLong(body.get("userId"));
        String status = str(body.get("status"));
        if (userId == null) throw new ServiceException("userId 必填");
        users.changeStatus(userId, status);
        return R.ok();
    }

    private static void requireLogin() {
        SecurityUtils.getLoginUser();
    }

    private static Long toLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try { return Long.parseLong(String.valueOf(o)); } catch (Exception e) { return null; }
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }
}
