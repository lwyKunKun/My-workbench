package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.infra.sys.SysStorageConfigEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/system/storage")
public class SysStorageController {
    private final StorageService storage;

    public SysStorageController(StorageService storage) {
        this.storage = storage;
    }

    @GetMapping("/list")
    public R<List<Map<String, Object>>> list() {
        SecurityUtils.getLoginUser();
        return R.ok(storage.list());
    }

    @GetMapping("/active")
    public R<Map<String, Object>> active() {
        SecurityUtils.getLoginUser();
        return R.ok(storage.active());
    }

    @Log(title = "对象存储", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody SysStorageConfigEntity body) {
        SecurityUtils.getLoginUser();
        storage.add(body);
        return R.ok();
    }

    @Log(title = "对象存储", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody SysStorageConfigEntity body) {
        SecurityUtils.getLoginUser();
        storage.update(body);
        return R.ok();
    }

    @Log(title = "对象存储", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        Long[] arr = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
        storage.delete(arr);
        return R.ok();
    }

    @Log(title = "对象存储", businessType = "UPDATE")
    @PutMapping("/{id}/active")
    public R<Void> activate(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        storage.activate(id);
        return R.ok();
    }

    @PostMapping("/{id}/test")
    public R<Map<String, Object>> test(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(storage.test(id));
    }

    /** 测试弹窗中尚未保存的配置（secretKey 留空时回填已存密钥） */
    @Log(title = "对象存储", businessType = "OTHER")
    @PostMapping("/test-config")
    public R<Map<String, Object>> testConfig(@RequestBody SysStorageConfigEntity body) {
        SecurityUtils.getLoginUser();
        return R.ok(storage.testUnsaved(body));
    }
}
