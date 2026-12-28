package com.workbench.api.life;

import com.workbench.api.admin.SecurityUtils;
import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 物业费空文件夹登记：列表 / 新建 / 删除。
 * 与文件上传（/system/oss）解耦——上传后目录由对象键推导，此接口只管空目录。
 */
@RestController
@RequestMapping("/life/property-fees/dirs")
public class PropertyFeeDirController {

    private final PropertyFeeDirService service;

    public PropertyFeeDirController(PropertyFeeDirService service) {
        this.service = service;
    }

    @GetMapping
    public R<List<String>> list() {
        SecurityUtils.getLoginUser();
        return R.ok(service.list());
    }

    @PostMapping
    public R<Void> create(@RequestBody Map<String, String> body) {
        SecurityUtils.getLoginUser();
        service.create(body == null ? null : body.get("dir"));
        return R.ok();
    }

    @DeleteMapping
    public R<Void> delete(@RequestParam String dir) {
        SecurityUtils.getLoginUser();
        service.delete(dir);
        return R.ok();
    }
}
