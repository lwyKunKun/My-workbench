package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 密码箱（零知识，对齐 personal-work /vault）。 */
@RestController
@RequestMapping("/vault")
public class VaultController {

    private final VaultService vault;

    public VaultController(VaultService vault) {
        this.vault = vault;
    }

    @GetMapping("/meta")
    public R<Map<String, Object>> meta() {
        SecurityUtils.getLoginUser();
        return R.ok(vault.getMeta());
    }

    /** 初始化/重置：body = {kdfSalt, verifyCipher, verifyNonce}（前端生成） */
    @Log(title = "密码箱", businessType = "INSERT")
    @PostMapping("/meta")
    public R<Void> initMeta(@RequestBody Map<String, String> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        vault.initMeta(body.get("kdfSalt"), body.get("verifyCipher"), body.get("verifyNonce"));
        return R.ok();
    }

    @GetMapping("/items")
    public R<List<Map<String, Object>>> items() {
        SecurityUtils.getLoginUser();
        return R.ok(vault.listItems());
    }

    @Log(title = "密码箱", businessType = "INSERT")
    @PostMapping("/item")
    public R<Void> add(@RequestBody VaultService.VaultItemPayload payload) {
        SecurityUtils.getLoginUser();
        if (payload == null) throw new ServiceException("请求体不能为空");
        vault.saveItem(payload);
        return R.ok();
    }

    @Log(title = "密码箱", businessType = "UPDATE")
    @PutMapping("/item")
    public R<Void> edit(@RequestBody VaultService.VaultItemPayload payload) {
        SecurityUtils.getLoginUser();
        if (payload == null) throw new ServiceException("请求体不能为空");
        vault.saveItem(payload);
        return R.ok();
    }

    @Log(title = "密码箱", businessType = "DELETE")
    @DeleteMapping("/item/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        vault.deleteItems(java.util.Arrays.stream(ids.split(","))
                .map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toList());
        return R.ok();
    }
}
