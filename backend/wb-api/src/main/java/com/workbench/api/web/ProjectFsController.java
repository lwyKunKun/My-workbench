package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.projectfs.ProjectFsService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/** 项目目录（场景绑定的真实磁盘目录）：浏览 / 新建 / 上传 / 预览。仅管理员。 */
@RestController
public class ProjectFsController {

    private final ProjectFsService fs;

    public ProjectFsController(ProjectFsService fs) {
        this.fs = fs;
    }

    @GetMapping("/api/project/list")
    public List<ProjectFsService.Entry> list(@RequestParam String scene,
                                             @RequestParam(defaultValue = "") String dir,
                                             Authentication auth) {
        requireAdmin(auth);
        return fs.list(scene, dir);
    }

    @PostMapping("/api/project/create")
    public Map<String, Object> create(@RequestBody Map<String, Object> body, Authentication auth) {
        requireAdmin(auth);
        fs.create((String) body.get("scene"), (String) body.getOrDefault("dir", ""),
                (String) body.get("name"), "dir".equals(body.get("kind")),
                (String) body.get("content"));
        return Map.of("created", true);
    }

    /** 上传（multipart/form-data：scene / dir / file）。 */
    @PostMapping("/api/project/upload")
    public Map<String, Object> upload(@RequestParam String scene,
                                      @RequestParam(defaultValue = "") String dir,
                                      @RequestParam MultipartFile file,
                                      Authentication auth) throws Exception {
        requireAdmin(auth);
        fs.upload(scene, dir, file.getOriginalFilename(), file.getBytes());
        return Map.of("uploaded", file.getOriginalFilename(), "size", file.getSize());
    }

    /** 删除（移入绑定目录的 .trash，可找回）。 */
    @PostMapping("/api/project/delete")
    public Map<String, Object> delete(@RequestBody Map<String, Object> body, Authentication auth) {
        requireAdmin(auth);
        fs.delete((String) body.get("scene"), (String) body.get("path"));
        return Map.of("deleted", true);
    }

    /** 重命名。 */
    @PostMapping("/api/project/rename")
    public Map<String, Object> rename(@RequestBody Map<String, Object> body, Authentication auth) {
        requireAdmin(auth);
        fs.rename((String) body.get("scene"), (String) body.get("path"),
                (String) body.get("name"));
        return Map.of("renamed", true);
    }

    /** 文件内容（预览/下载）。 */
    @GetMapping("/api/project/raw")
    public ResponseEntity<ByteArrayResource> raw(@RequestParam String scene,
                                                 @RequestParam String path,
                                                 Authentication auth) {
        requireAdmin(auth);
        ProjectFsService.FileBody body = fs.raw(scene, path);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(body.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename*=UTF-8''" + java.net.URLEncoder.encode(
                                path.substring(path.lastIndexOf('/') + 1),
                                java.nio.charset.StandardCharsets.UTF_8))
                .body(new ByteArrayResource(body.bytes()));
    }

    private static void requireAdmin(Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        if (!c.isAdmin()) {
            throw new org.springframework.security.access.AccessDeniedException("仅管理员可操作");
        }
    }
}
