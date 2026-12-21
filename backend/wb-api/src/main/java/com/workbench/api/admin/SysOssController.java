package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/system/oss")
public class SysOssController {
    private final OssFileService oss;

    public SysOssController(OssFileService oss) {
        this.oss = oss;
    }

    @GetMapping("/list")
    public TableDataInfo<Map<String, Object>> list(
            @RequestParam(required = false) String originalName,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return oss.page(originalName, pageNum, pageSize);
    }

    @Log(title = "文件管理", businessType = "INSERT")
    @PostMapping("/upload")
    public R<Map<String, Object>> upload(@RequestParam("file") MultipartFile file) {
        SecurityUtils.getLoginUser();
        return R.ok(oss.upload(file));
    }

    @GetMapping("/download/{ossId}")
    public R<String> download(@PathVariable Long ossId) {
        SecurityUtils.getLoginUser();
        return R.ok(oss.downloadUrl(ossId));
    }

    /** 直接读文件流（本机 local 存储）。 */
    @GetMapping("/raw/{ossId}")
    public ResponseEntity<Resource> raw(@PathVariable Long ossId) {
        SecurityUtils.getLoginUser();
        return oss.raw(ossId);
    }

    @Log(title = "文件管理", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        Long[] arr = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
        oss.delete(arr);
        return R.ok();
    }
}
