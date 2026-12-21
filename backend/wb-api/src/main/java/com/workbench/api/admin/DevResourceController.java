package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.dev.DevResourceEntity;
import com.workbench.infra.dev.DevTemplateEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;

/** 开发资源（移植 personal-work：/dev/template + /dev/resource）。 */
@RestController
public class DevResourceController {

    private final DevResourceService dev;

    public DevResourceController(DevResourceService dev) {
        this.dev = dev;
    }

    // ---------- 模板库 ----------

    @GetMapping("/dev/template/list")
    public TableDataInfo<DevTemplateEntity> templateList(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return dev.pageTemplates(title, status, pageNum, pageSize);
    }

    @GetMapping("/dev/template/{id:\\d+}")
    public R<DevTemplateEntity> templateGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(dev.getTemplate(id));
    }

    @Log(title = "开发模板", businessType = "INSERT")
    @PostMapping("/dev/template")
    public R<Void> templateAdd(@RequestBody DevTemplateEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        dev.addTemplate(body);
        return R.ok();
    }

    @Log(title = "开发模板", businessType = "UPDATE")
    @PutMapping("/dev/template")
    public R<Void> templateEdit(@RequestBody DevTemplateEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        dev.updateTemplate(body);
        return R.ok();
    }

    @Log(title = "开发模板", businessType = "DELETE")
    @DeleteMapping("/dev/template/{ids}")
    public R<Void> templateRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        dev.deleteTemplates(parseIds(ids));
        return R.ok();
    }

    // ---------- 工具收藏 ----------

    @GetMapping("/dev/resource/list")
    public TableDataInfo<DevResourceEntity> resourceList(
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String resourceType,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return dev.pageResources(name, resourceType, status, pageNum, pageSize);
    }

    @GetMapping("/dev/resource/{id:\\d+}")
    public R<DevResourceEntity> resourceGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(dev.getResource(id));
    }

    @Log(title = "工具收藏", businessType = "INSERT")
    @PostMapping("/dev/resource")
    public R<Void> resourceAdd(@RequestBody DevResourceEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        dev.addResource(body);
        return R.ok();
    }

    @Log(title = "工具收藏", businessType = "UPDATE")
    @PutMapping("/dev/resource")
    public R<Void> resourceEdit(@RequestBody DevResourceEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        dev.updateResource(body);
        return R.ok();
    }

    @Log(title = "工具收藏", businessType = "DELETE")
    @DeleteMapping("/dev/resource/{ids}")
    public R<Void> resourceRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        dev.deleteResources(parseIds(ids));
        return R.ok();
    }

    private static Long[] parseIds(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toArray(Long[]::new);
    }
}
