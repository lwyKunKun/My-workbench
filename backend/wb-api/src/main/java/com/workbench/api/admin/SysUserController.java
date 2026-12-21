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
            @RequestParam(required = false) String phonenumber,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        requireLogin();
        // userName 参数同时支持搜用户名/昵称/手机号
        String keyword = userName;
        if ((keyword == null || keyword.isBlank()) && phonenumber != null) {
            keyword = phonenumber;
        }
        return users.page(keyword, status, pageNum, pageSize);
    }

    @GetMapping("/{userId:\\d+}")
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
                body.get("phonenumber"),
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
                str(body.get("phonenumber")),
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

    /**
     * 重置密码。body 可只传 userId：密码重置为手机号后 6 位。
     * 返回 data.newPassword 明文（仅本次）。
     */
    @Log(title = "用户管理", businessType = "UPDATE")
    @PutMapping("/resetPwd")
    public R<Map<String, String>> resetPwd(@RequestBody Map<String, Object> body) {
        requireLogin();
        Long userId = toLong(body.get("userId"));
        String password = str(body.get("password"));
        if (userId == null) throw new ServiceException("userId 必填");
        // 空串视为未传，走手机号后 6 位
        if (password != null && password.isBlank()) password = null;
        String raw = users.resetPwd(userId, password);
        return R.ok(Map.of("newPassword", raw));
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
