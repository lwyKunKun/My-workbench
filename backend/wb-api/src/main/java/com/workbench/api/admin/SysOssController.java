package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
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
            @RequestParam(required = false) String fileSuffix,
            @RequestParam(required = false) String storageName,
            @RequestParam(required = false) String fileNamePrefix,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return oss.page(originalName, fileSuffix, storageName, fileNamePrefix, pageNum, pageSize);
    }

    @Log(title = "文件管理", businessType = "INSERT")
    @PostMapping("/upload")
    public R<Map<String, Object>> upload(@RequestParam("file") MultipartFile file,
                                         @RequestParam(required = false) String dir) {
        SecurityUtils.getLoginUser();
        return R.ok(oss.upload(file, dir));
    }

    @GetMapping("/download/{ossId}")
    public R<String> download(@PathVariable Long ossId) {
        SecurityUtils.getLoginUser();
        return R.ok(oss.downloadUrl(ossId));
    }

    /** 流式读取文件（local / 云 OSS 统一代理，支持 Range 分段用于视频/音频播放） */
    @GetMapping("/raw/{ossId}")
    public void raw(@PathVariable Long ossId,
                    @RequestHeader(value = "Range", required = false) String range,
                    @RequestParam(defaultValue = "false") boolean download,
                    HttpServletResponse response) throws IOException {
        SecurityUtils.getLoginUser();
        oss.raw(ossId, range, download, response);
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
