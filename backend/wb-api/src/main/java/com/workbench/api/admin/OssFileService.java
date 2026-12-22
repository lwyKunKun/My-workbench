package com.workbench.api.admin;

import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysOssEntity;
import com.workbench.infra.sys.SysOssJpa;
import com.workbench.infra.sys.SysStorageConfigEntity;
import com.workbench.infra.sys.SysStorageConfigJpa;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** 文件管理：local 存储写入本机目录并记 sys_oss。 */
@Service
public class OssFileService {
    private final SysOssJpa ossRepo;
    private final SysStorageConfigJpa storageRepo;
    private final StorageService storage;

    public OssFileService(SysOssJpa ossRepo, SysStorageConfigJpa storageRepo, StorageService storage) {
        this.ossRepo = ossRepo;
        this.storageRepo = storageRepo;
        this.storage = storage;
    }

    public TableDataInfo<Map<String, Object>> page(String originalName, int pageNum, int pageSize) {
        Page<SysOssEntity> p = ossRepo.search(
                originalName == null ? "" : originalName,
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysOssEntity o : p.getContent()) rows.add(toVo(o));
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    @Transactional
    public Map<String, Object> upload(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new ServiceException("上传文件不能为空");
        SysStorageConfigEntity cfg = storage.requireActive();
        if (!"local".equalsIgnoreCase(cfg.provider)) {
            throw new ServiceException("当前启用存储为 " + cfg.provider
                    + "，本阶段仅实现 local 上传。请在「对象存储」启用 local-default。");
        }
        String original = file.getOriginalFilename() == null ? "file" : file.getOriginalFilename();
        String suffix = "";
        int dot = original.lastIndexOf('.');
        if (dot >= 0) suffix = original.substring(dot + 1).toLowerCase();

        String objectKey = LocalDate.now() + "/"
                + UUID.randomUUID().toString().replace("-", "")
                + (suffix.isEmpty() ? "" : "." + suffix);
        Path root = storage.localPath(cfg);
        Path dest = root.resolve(objectKey).normalize();
        if (!dest.startsWith(root)) throw new ServiceException("非法路径");
        try {
            Files.createDirectories(dest.getParent());
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, dest, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (Exception e) {
            throw new ServiceException("写入本地文件失败: " + e.getMessage());
        }

        SysOssEntity oss = new SysOssEntity();
        oss.originalName = original;
        oss.fileSuffix = suffix;
        oss.fileName = objectKey;
        oss.bucket = cfg.bucketName;
        oss.storageName = cfg.storageName;
        oss.size = file.getSize();
        oss.contentType = file.getContentType() == null ? "application/octet-stream" : file.getContentType();
        oss.createTime = Instant.now();
        try {
            oss.createBy = SecurityUtils.getLoginUser().getUsername();
        } catch (Exception ignored) {
        }
        ossRepo.save(oss);
        oss.url = "/system/oss/raw/" + oss.ossId;
        ossRepo.save(oss);
        return toVo(oss);
    }

    /** 程序内生成文件转存（AI 绘画等）：写 local 存储并记录 sys_oss */
    @Transactional
    public Map<String, Object> storeBytes(String fileName, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw new ServiceException("文件内容为空");
        SysStorageConfigEntity cfg = storage.requireActive();
        if (!"local".equalsIgnoreCase(cfg.provider)) {
            throw new ServiceException("当前启用存储为 " + cfg.provider + "，本阶段仅实现 local 存储。");
        }
        String suffix = "";
        int dot = fileName.lastIndexOf('.');
        if (dot >= 0) suffix = fileName.substring(dot + 1).toLowerCase();
        String objectKey = LocalDate.now() + "/"
                + UUID.randomUUID().toString().replace("-", "")
                + (suffix.isEmpty() ? "" : "." + suffix);
        Path root = storage.localPath(cfg);
        Path dest = root.resolve(objectKey).normalize();
        if (!dest.startsWith(root)) throw new ServiceException("非法路径");
        try {
            Files.createDirectories(dest.getParent());
            Files.write(dest, bytes);
        } catch (Exception e) {
            throw new ServiceException("写入本地文件失败: " + e.getMessage());
        }
        SysOssEntity oss = new SysOssEntity();
        oss.originalName = fileName;
        oss.fileSuffix = suffix;
        oss.fileName = objectKey;
        oss.bucket = cfg.bucketName;
        oss.storageName = cfg.storageName;
        oss.size = (long) bytes.length;
        oss.contentType = suffix.equals("png") ? "image/png" : "image/jpeg";
        oss.createTime = Instant.now();
        try {
            oss.createBy = SecurityUtils.getLoginUser().getUsername();
        } catch (Exception ignored) {
        }
        ossRepo.save(oss);
        oss.url = "/system/oss/raw/" + oss.ossId;
        ossRepo.save(oss);
        return toVo(oss);
    }

    public ResponseEntity<Resource> raw(Long ossId) {
        SysOssEntity o = require(ossId);
        Path file = resolveFile(o);
        if (!Files.isRegularFile(file)) throw new ServiceException("文件实体不存在: " + file);
        Resource res = new FileSystemResource(file);
        String ct = StringUtils.hasText(o.contentType) ? o.contentType : MediaType.APPLICATION_OCTET_STREAM_VALUE;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + sanitize(o.originalName) + "\"")
                .contentType(MediaType.parseMediaType(ct))
                .body(res);
    }

    public String downloadUrl(Long ossId) {
        require(ossId);
        return "/system/oss/raw/" + ossId;
    }

    @Transactional
    public void delete(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            SysOssEntity o = require(id);
            try {
                Files.deleteIfExists(resolveFile(o));
            } catch (Exception ignored) {
            }
            ossRepo.deleteById(id);
        }
    }

    private Path resolveFile(SysOssEntity o) {
        SysStorageConfigEntity cfg = storageRepo.findByStorageName(
                        StringUtils.hasText(o.storageName) ? o.storageName : "local-default")
                .orElseGet(storage::requireActive);
        Path root = storage.localPath(cfg);
        Path dest = root.resolve(o.fileName).normalize();
        if (!dest.startsWith(root)) throw new ServiceException("非法文件路径");
        return dest;
    }

    private SysOssEntity require(Long id) {
        return ossRepo.findById(id).orElseThrow(() -> new ServiceException("文件不存在"));
    }

    private static String sanitize(String name) {
        if (name == null) return "file";
        return name.replace("\"", "");
    }

    private static Map<String, Object> toVo(SysOssEntity o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ossId", o.ossId);
        m.put("fileName", o.fileName);
        m.put("originalName", o.originalName);
        m.put("fileSuffix", o.fileSuffix);
        m.put("url", o.url);
        m.put("bucket", o.bucket);
        m.put("size", o.size);
        m.put("contentType", o.contentType);
        m.put("storageName", o.storageName);
        m.put("createBy", o.createBy);
        m.put("createTime", o.createTime);
        return m;
    }
}
