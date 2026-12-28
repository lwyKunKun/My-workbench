package com.workbench.api.admin;

import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysOssEntity;
import com.workbench.infra.sys.SysOssJpa;
import com.workbench.infra.sys.SysStorageConfigEntity;
import com.workbench.infra.sys.SysStorageConfigJpa;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** 文件管理：支持 local 本机存储与 s3 兼容云存储（阿里云 OSS / COS / MinIO 等）。 */
@Service
public class OssFileService {
    private static final Logger log = LoggerFactory.getLogger(OssFileService.class);

    private final SysOssJpa ossRepo;
    private final SysStorageConfigJpa storageRepo;
    private final StorageService storage;
    private final OssS3ClientManager s3;

    public OssFileService(SysOssJpa ossRepo, SysStorageConfigJpa storageRepo,
                          StorageService storage, OssS3ClientManager s3) {
        this.ossRepo = ossRepo;
        this.storageRepo = storageRepo;
        this.storage = storage;
        this.s3 = s3;
    }

    public TableDataInfo<Map<String, Object>> page(String originalName, String fileSuffix,
                                                   String storageName, String fileNamePrefix,
                                                   int pageNum, int pageSize) {
        String suffix = fileSuffix == null ? "" : fileSuffix.trim().replaceFirst("^\\.", "").toLowerCase(Locale.ROOT);
        String storageFilter = storageName == null ? "" : storageName.trim();
        Page<SysOssEntity> p = ossRepo.search(
                originalName == null ? "" : originalName.trim(), suffix, storageFilter,
                fileNamePrefix == null ? "" : fileNamePrefix.trim(),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        // 一次性加载全部存储配置，避免每行查询 N+1
        Map<String, SysStorageConfigEntity> cfgMap = new HashMap<>();
        for (SysStorageConfigEntity c : storageRepo.findAllByOrderByStorageIdAsc()) {
            cfgMap.put(c.storageName, c);
        }
        SysStorageConfigEntity fallback = null;
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysOssEntity o : p.getContent()) {
            SysStorageConfigEntity cfg = cfgMap.get(o.storageName);
            if (cfg == null) {
                if (fallback == null) fallback = storage.requireActive();
                cfg = fallback;
            }
            rows.add(toVo(o, cfg));
        }
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    @Transactional
    public Map<String, Object> upload(MultipartFile file, String dir) {
        if (file == null || file.isEmpty()) throw new ServiceException("上传文件不能为空");
        SysStorageConfigEntity cfg = storage.requireActive();
        String original = cleanOriginalName(file.getOriginalFilename());
        String contentType = StringUtils.hasText(file.getContentType())
                && !"application/octet-stream".equalsIgnoreCase(file.getContentType())
                ? file.getContentType() : guessContentType(suffixOf(original), original);
        try {
            byte[] bytes = file.getBytes();
            return storeInternal(cfg, original, bytes, contentType, dir);
        } catch (IOException e) {
            throw new ServiceException("读取上传流失败: " + e.getMessage());
        }
    }

    /** 程序内生成文件转存（AI 绘画、日志清空前 CSV 归档等）：写当前启用存储并记录 sys_oss */
    @Transactional
    public Map<String, Object> storeBytes(String fileName, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw new ServiceException("文件内容为空");
        SysStorageConfigEntity cfg = storage.requireActive();
        String original = cleanOriginalName(fileName);
        String contentType = guessContentType(suffixOf(original), original);
        return storeInternal(cfg, original, bytes, contentType, null);
    }

    private Map<String, Object> storeInternal(SysStorageConfigEntity cfg, String original,
                                              byte[] bytes, String contentType, String dir) {
        long size = bytes.length;
        String suffix = suffixOf(original);
        String cleanDir = cleanDir(dir);
        String relKey = (cleanDir.isEmpty() ? "" : cleanDir + "/")
                + LocalDate.now() + "/"
                + UUID.randomUUID().toString().replace("-", "")
                + (suffix.isEmpty() ? "" : "." + suffix);

        String objectKey;
        if ("local".equalsIgnoreCase(cfg.provider)) {
            Path root = storage.localPath(cfg);
            Path dest = root.resolve(relKey).normalize();
            if (!dest.startsWith(root)) throw new ServiceException("非法存储路径");
            try {
                Files.createDirectories(dest.getParent());
                Files.write(dest, bytes);
            } catch (Exception e) {
                try { Files.deleteIfExists(dest); } catch (Exception ignored) {}
                throw new ServiceException("写入本地文件失败: " + e.getMessage());
            }
            objectKey = relKey;
        } else if ("s3".equalsIgnoreCase(cfg.provider)) {
            String prefix = cfg.objectPrefix == null ? "" : cfg.objectPrefix.replaceAll("^/+|/+$", "");
            objectKey = (prefix.isEmpty() ? "" : prefix + "/") + relKey;
            if (objectKey.length() > 250) throw new ServiceException("存储前缀过长，对象键超过长度限制");
            s3.putObject(cfg, objectKey, bytes, contentType);
        } else {
            throw new ServiceException("暂不支持的存储类型: " + cfg.provider);
        }

        SysOssEntity oss = new SysOssEntity();
        oss.originalName = original;
        oss.fileSuffix = suffix;
        oss.fileName = objectKey;
        oss.bucket = cfg.bucketName;
        oss.storageName = cfg.storageName;
        oss.size = size;
        oss.contentType = contentType;
        oss.createTime = Instant.now();
        try {
            oss.createBy = SecurityUtils.getLoginUser().getUsername();
        } catch (Exception ignored) {
        }
        ossRepo.save(oss);
        oss.url = canonicalUrl(oss, cfg);
        ossRepo.save(oss);
        return toVo(oss, cfg);
    }

    /** 流式读取文件：本地盘与云 OSS 都走后端代理，支持 Range 分段（视频拖动进度条） */
    public void raw(Long ossId, String rangeHeader, boolean download, HttpServletResponse resp) throws IOException {
        SysOssEntity o = require(ossId);
        SysStorageConfigEntity cfg = resolveStorageFor(o);
        String filename = StringUtils.hasText(o.originalName) ? o.originalName : "file";
        String ct = StringUtils.hasText(o.contentType) ? o.contentType : guessContentType(o.fileSuffix, filename);
        if (ct.startsWith("text/") && !ct.toLowerCase(Locale.ROOT).contains("charset")) {
            ct = ct + "; charset=UTF-8";
        }

        if (cfg != null && "s3".equalsIgnoreCase(cfg.provider)) {
            writeS3Raw(o, cfg, rangeHeader, ct, filename, download, resp);
            return;
        }
        Path file = resolveLocalFile(o, cfg);
        if (!Files.isRegularFile(file)) throw new ServiceException("文件实体不存在，可能已被移动或删除");
        long total = Files.size(file);
        long[] r = parseRange(rangeHeader, total);
        if (rangeHeader != null && !rangeHeader.isBlank() && r == null) {
            resp.setStatus(416);
            resp.setHeader("Content-Range", "bytes */" + total);
            return;
        }
        boolean partial = r != null;
        long start = partial ? r[0] : 0;
        long len = partial ? (r[1] - r[0] + 1) : total;
        setCommonHeaders(resp, ct, filename, download);
        resp.setStatus(partial ? 206 : 200);
        if (partial) resp.setHeader("Content-Range", "bytes " + start + "-" + r[1] + "/" + total);
        resp.setContentLengthLong(len);
        try (InputStream in = Files.newInputStream(file)) {
            in.skipNBytes(start);
            copyBounded(in, resp.getOutputStream(), len);
        } catch (IOException e) {
            if (!resp.isCommitted()) throw e;
        }
        resp.flushBuffer();
    }

    private void writeS3Raw(SysOssEntity o, SysStorageConfigEntity cfg, String rangeHeader,
                            String ct, String filename, boolean download, HttpServletResponse resp) throws IOException {
        String range = validRange(rangeHeader);
        try (ResponseInputStream<GetObjectResponse> stream = s3.openStream(cfg, o.fileName, range)) {
            GetObjectResponse meta = stream.response();
            setCommonHeaders(resp, StringUtils.hasText(meta.contentType()) ? meta.contentType() : ct, filename, download);
            if (StringUtils.hasText(meta.contentRange())) {
                resp.setStatus(206);
                resp.setHeader("Content-Range", meta.contentRange());
            } else {
                resp.setStatus(200);
            }
            if (meta.contentLength() != null) resp.setContentLengthLong(meta.contentLength());
            stream.transferTo(resp.getOutputStream());
            resp.flushBuffer();
        } catch (Exception e) {
            S3Exception s3e = findS3Exception(e);
            if (s3e != null && s3e.statusCode() == 416 && !resp.isCommitted()) {
                resp.resetBuffer();
                resp.setStatus(416);
                return;
            }
            if (e instanceof IOException && resp.isCommitted()) {
                // 客户端中途关闭下载属正常行为
                return;
            }
            if (s3e != null && (s3e.statusCode() == 404 || "NoSuchKey".equals(s3e.awsErrorDetails() != null ? s3e.awsErrorDetails().errorCode() : null))) {
                throw new ServiceException("云存储中未找到该文件（可能已在 OSS 控制台侧被删除）");
            }
            throw e instanceof ServiceException se ? se : new ServiceException("读取文件失败: " + e.getMessage());
        }
    }

    public String downloadUrl(Long ossId) {
        SysOssEntity o = require(ossId);
        SysStorageConfigEntity cfg = resolveStorageFor(o);
        if (cfg != null && "s3".equalsIgnoreCase(cfg.provider)) {
            try {
                // 预签名 URL 直接带 responseContentDisposition，浏览器 window.open 无需携带 token 即可下载
                return s3.presignedGetUrl(cfg, o.fileName, o.originalName);
            } catch (Exception e) {
                log.warn("生成 OSS 下载预签名失败，回退后端代理下载: {}", e.getMessage());
            }
        }
        return "/system/oss/raw/" + o.ossId + "?download=1";
    }

    /** 供作品画廊等按 ossId 实时刷新有效链接（避免私有桶预签名 URL 过期） */
    public String freshUrl(Long ossId) {
        SysOssEntity o = ossRepo.findById(ossId).orElse(null);
        if (o == null) return null;
        return toVo(o, resolveStorageFor(o)).get("url").toString();
    }

    @Transactional
    public void delete(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            SysOssEntity o = ossRepo.findById(id).orElse(null);
            if (o == null) continue;
            SysStorageConfigEntity cfg = null;
            try {
                cfg = resolveStorageFor(o);
            } catch (Exception e) {
                // 原存储配置已删除且无启用配置时降级为仅删记录，避免记录永久无法删除
                log.warn("解析存储配置失败，跳过远端清理 ossId={}: {}", id, e.getMessage());
            }
            if (cfg != null && "s3".equalsIgnoreCase(cfg.provider)) {
                try {
                    s3.deleteObject(cfg, o.fileName);
                } catch (Exception e) {
                    log.warn("删除远端对象失败 {}: {}", o.fileName, e.getMessage());
                }
            } else if (cfg != null) {
                try {
                    Files.deleteIfExists(resolveLocalFile(o, cfg));
                } catch (Exception e) {
                    log.warn("删除本地文件失败 {}: {}", o.fileName, e.getMessage());
                }
            }
            ossRepo.delete(o);
        }
    }

    private Path resolveLocalFile(SysOssEntity o, SysStorageConfigEntity cfg) {
        Path root = storage.localPath(cfg);
        Path dest = root.resolve(o.fileName).normalize();
        if (!dest.startsWith(root)) throw new ServiceException("非法文件路径");
        return dest;
    }

    private SysStorageConfigEntity resolveStorageFor(SysOssEntity o) {
        if (StringUtils.hasText(o.storageName)) {
            var found = storageRepo.findByStorageName(o.storageName);
            if (found.isPresent()) return found.get();
        }
        return storage.requireActive();
    }

    private String canonicalUrl(SysOssEntity o, SysStorageConfigEntity cfg) {
        if (cfg != null && "s3".equalsIgnoreCase(cfg.provider)
                && (Boolean.TRUE.equals(cfg.publicRead) || StringUtils.hasText(cfg.publicBaseUrl))) {
            try {
                return s3.publicUrl(cfg, o.fileName);
            } catch (Exception ignored) {
            }
        }
        return "/system/oss/raw/" + o.ossId;
    }

    private Map<String, Object> toVo(SysOssEntity o, SysStorageConfigEntity cfg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ossId", o.ossId);
        m.put("fileName", o.fileName);
        m.put("originalName", o.originalName);
        m.put("fileSuffix", o.fileSuffix);
        String urlType = "local";
        String url = "/system/oss/raw/" + o.ossId;
        String provider = cfg == null ? "local" : cfg.provider;
        if (cfg != null && "s3".equalsIgnoreCase(cfg.provider)) {
            if (Boolean.TRUE.equals(cfg.publicRead) || StringUtils.hasText(cfg.publicBaseUrl)) {
                try {
                    url = s3.publicUrl(cfg, o.fileName);
                    urlType = "public";
                } catch (Exception ignored) {
                }
            } else {
                try {
                    url = s3.presignedGetUrl(cfg, o.fileName, null);
                    urlType = "presign";
                } catch (Exception e) {
                    log.warn("生成预览预签名失败 ossId={}: {}", o.ossId, e.getMessage());
                }
            }
        }
        m.put("url", url);
        m.put("urlType", urlType);
        m.put("provider", provider);
        m.put("presignExpireMinutes", s3.resolveExpireMinutes(cfg));
        m.put("bucket", o.bucket);
        m.put("size", o.size);
        m.put("contentType", o.contentType);
        m.put("storageName", o.storageName);
        m.put("createBy", o.createBy);
        m.put("createTime", o.createTime);
        return m;
    }

    private SysOssEntity require(Long id) {
        return ossRepo.findById(id).orElseThrow(() -> new ServiceException("文件不存在"));
    }

    // ---------- 工具方法 ----------

    private static void setCommonHeaders(HttpServletResponse resp, String contentType, String filename, boolean download) {
        resp.setHeader("Content-Type", contentType);
        resp.setHeader("Content-Disposition", OssS3ClientManager.contentDisposition(download ? "attachment" : "inline", filename));
        resp.setHeader("Accept-Ranges", "bytes");
        resp.setHeader("Cache-Control", "private, max-age=60");
    }

    /** 解析单段 Range（bytes=a-b / a- / -n），返回 [start, end]，非法返回 null */
    private static long[] parseRange(String header, long total) {
        if (header == null || header.isBlank() || total <= 0) return null;
        String v = validRange(header);
        if (v == null) return null;
        try {
            String spec = v.substring("bytes=".length()).split(",")[0].trim();
            int dash = spec.indexOf('-');
            long start;
            long end;
            if (dash == 0) {
                long suffixLen = Long.parseLong(spec.substring(1));
                if (suffixLen <= 0) return null;
                start = Math.max(0, total - suffixLen);
                end = total - 1;
            } else {
                start = Long.parseLong(spec.substring(0, dash));
                end = dash == spec.length() - 1 ? total - 1 : Long.parseLong(spec.substring(dash + 1));
            }
            if (start < 0 || start >= total || end < start) return null;
            return new long[]{start, Math.min(end, total - 1)};
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String validRange(String header) {
        if (header == null) return null;
        String h = header.trim();
        if (!h.matches("bytes=[0-9]+-[0-9]*(,[0-9]+-[0-9]*)*|bytes=-[0-9]+")) return null;
        // 多段只取第一段，避免代理层组装 multipart 复杂度
        int comma = h.indexOf(',');
        return comma > 0 ? h.substring(0, comma) : h;
    }

    private static void copyBounded(InputStream in, OutputStream out, long len) throws IOException {
        byte[] buf = new byte[64 * 1024];
        long remaining = len;
        while (remaining > 0) {
            int n = in.read(buf, 0, (int) Math.min(buf.length, remaining));
            if (n < 0) break;
            out.write(buf, 0, n);
            remaining -= n;
        }
    }

    private static S3Exception findS3Exception(Throwable e) {
        Throwable cur = e;
        while (cur != null) {
            if (cur instanceof S3Exception s3e) return s3e;
            cur = cur.getCause();
        }
        return null;
    }

    private static String cleanOriginalName(String name) {
        String n = name == null || name.isBlank() ? "file" : name.replace('\\', '/');
        n = n.substring(n.lastIndexOf('/') + 1).replaceAll("[\\r\\n\"]", "_").trim();
        if (n.isEmpty()) n = "file";
        return n.length() > 240 ? n.substring(n.length() - 240) : n;
    }

    private static String suffixOf(String filename) {
        if (filename == null) return "";
        int dot = filename.lastIndexOf('.');
        if (dot <= 0 || dot >= filename.length() - 1) return "";
        String s = filename.substring(dot + 1).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        return s.length() > 20 ? s.substring(0, 20) : s;
    }

    private static String cleanDir(String dir) {
        if (dir == null || dir.isBlank()) return "";
        String d = dir.trim().replace('\\', '/').replaceAll("^/+|/+$", "");
        if (d.length() > 120) throw new ServiceException("上传目录过长");
        for (String seg : d.split("/")) {
            if (seg.isBlank() || seg.equals(".") || seg.equals("..")) {
                throw new ServiceException("上传目录包含非法目录段");
            }
        }
        return d;
    }

    private static String guessContentType(String suffix, String name) {
        String ext = suffix != null ? suffix : "";
        if (ext.isEmpty() && name != null) ext = suffixOf(name);
        return switch (ext) {
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "gif" -> "image/gif";
            case "webp" -> "image/webp";
            case "bmp" -> "image/bmp";
            case "svg" -> "image/svg+xml";
            case "ico" -> "image/x-icon";
            case "avif" -> "image/avif";
            case "mp4" -> "video/mp4";
            case "webm" -> "video/webm";
            case "mov" -> "video/quicktime";
            case "m4v" -> "video/x-m4v";
            case "mp3" -> "audio/mpeg";
            case "wav" -> "audio/wav";
            case "ogg" -> "audio/ogg";
            case "m4a" -> "audio/mp4";
            case "flac" -> "audio/flac";
            case "pdf" -> "application/pdf";
            case "txt", "log" -> "text/plain; charset=UTF-8";
            case "md" -> "text/markdown; charset=UTF-8";
            case "csv" -> "text/csv; charset=UTF-8";
            case "json" -> "application/json";
            case "xml" -> "application/xml";
            case "html", "htm" -> "text/html";
            case "css" -> "text/css";
            case "zip" -> "application/zip";
            case "gz" -> "application/gzip";
            case "doc" -> "application/msword";
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "xls" -> "application/vnd.ms-excel";
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "ppt" -> "application/vnd.ms-powerpoint";
            case "pptx" -> "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            default -> "application/octet-stream";
        };
    }
}
