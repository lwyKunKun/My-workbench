package com.workbench.api.admin;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysStorageConfigEntity;
import com.workbench.infra.sys.SysStorageConfigJpa;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.file.*;
import java.time.Instant;
import java.util.*;

/** 对象存储配置 + 当前启用项解析（local 本机盘；s3 配置可登记，上传阶段要求 local）。 */
@Service
public class StorageService {
    private final SysStorageConfigJpa configs;

    @Value("${workbench.oss.local-root:${user.home}/Documents/workbench-oss}")
    private String localRoot;

    public StorageService(SysStorageConfigJpa configs) {
        this.configs = configs;
    }

    public String getLocalRoot() {
        return expandHome(localRoot);
    }

    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (SysStorageConfigEntity c : configs.findAllByOrderByStorageIdAsc()) {
            out.add(toVo(c));
        }
        return out;
    }

    public Map<String, Object> active() {
        SysStorageConfigEntity c = configs.findFirstByIsActiveTrue().orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        if (c == null) {
            m.put("configured", false);
            m.put("provider", "none");
            m.put("message", "未启用任何存储，将回落 local-default 或自动创建");
            return m;
        }
        m.put("configured", true);
        m.put("storageId", c.storageId);
        m.put("storageName", c.storageName);
        m.put("provider", c.provider);
        m.put("bucketName", c.bucketName);
        m.put("localRoot", "local".equalsIgnoreCase(c.provider) ? getLocalRoot() : null);
        return m;
    }

    public SysStorageConfigEntity requireActive() {
        return configs.findFirstByIsActiveTrue()
                .orElseGet(() -> configs.findByStorageName("local-default")
                        .orElseThrow(() -> new ServiceException("未配置对象存储，请在「对象存储」新增并启用")));
    }

    @Transactional
    public void add(SysStorageConfigEntity e) {
        if (!StringUtils.hasText(e.storageName)) throw new ServiceException("存储名称必填");
        if (configs.existsByStorageName(e.storageName.trim())) throw new ServiceException("存储名称已存在");
        e.storageName = e.storageName.trim();
        if (!StringUtils.hasText(e.provider)) e.provider = "local";
        if (!StringUtils.hasText(e.bucketName)) e.bucketName = "files";
        if (e.isActive == null) e.isActive = false;
        e.createTime = Instant.now();
        try { e.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        if (Boolean.TRUE.equals(e.isActive)) configs.clearActive();
        configs.save(e);
        ensureLocalDir(e);
    }

    @Transactional
    public void update(SysStorageConfigEntity e) {
        if (e.storageId == null) throw new ServiceException("storageId 必填");
        SysStorageConfigEntity db = configs.findById(e.storageId)
                .orElseThrow(() -> new ServiceException("存储配置不存在"));
        if (StringUtils.hasText(e.provider)) db.provider = e.provider;
        if (e.endpoint != null) db.endpoint = e.endpoint;
        if (e.region != null) db.region = e.region;
        if (StringUtils.hasText(e.bucketName)) db.bucketName = e.bucketName;
        if (e.publicRead != null) db.publicRead = e.publicRead;
        if (e.presignExpireMinutes != null) db.presignExpireMinutes = e.presignExpireMinutes;
        if (e.pathStyle != null) db.pathStyle = e.pathStyle;
        if (e.publicBaseUrl != null) db.publicBaseUrl = e.publicBaseUrl;
        if (e.objectPrefix != null) db.objectPrefix = e.objectPrefix;
        if (e.accessKey != null) db.accessKey = e.accessKey;
        if (e.secretKey != null && !e.secretKey.isBlank()) db.secretKey = e.secretKey; // 空则不改密
        if (e.remark != null) db.remark = e.remark;
        if (e.isActive != null && e.isActive && !Boolean.TRUE.equals(db.isActive)) {
            configs.clearActive();
            db.isActive = true;
        }
        configs.save(db);
        ensureLocalDir(db);
    }

    @Transactional
    public void delete(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            SysStorageConfigEntity c = configs.findById(id)
                    .orElseThrow(() -> new ServiceException("存储配置不存在: " + id));
            if (Boolean.TRUE.equals(c.isActive)) throw new ServiceException("当前启用的存储不能删除，请先切换启用项");
            if ("local-default".equals(c.storageName)) throw new ServiceException("默认本地存储不能删除");
            configs.deleteById(id);
        }
    }

    @Transactional
    public void activate(Long id) {
        SysStorageConfigEntity c = configs.findById(id)
                .orElseThrow(() -> new ServiceException("存储配置不存在"));
        configs.clearActive();
        c.isActive = true;
        configs.save(c);
        ensureLocalDir(c);
    }

    public Map<String, Object> test(Long id) {
        SysStorageConfigEntity c = configs.findById(id)
                .orElseThrow(() -> new ServiceException("存储配置不存在"));
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("storageName", c.storageName);
        r.put("provider", c.provider);
        try {
            if ("local".equalsIgnoreCase(c.provider)) {
                Path root = localPath(c);
                Files.createDirectories(root);
                Path probe = root.resolve(".wb-oss-probe");
                Files.writeString(probe, "ok-" + Instant.now());
                String read = Files.readString(probe);
                Files.deleteIfExists(probe);
                r.put("ok", true);
                r.put("message", "本地目录可写: " + root + " · probe=" + read);
                r.put("path", root.toString());
            } else if ("s3".equalsIgnoreCase(c.provider)) {
                // 轻量连通：检查必填项（完整 S3 SDK 后续再接）
                if (!StringUtils.hasText(c.endpoint) || !StringUtils.hasText(c.bucketName)) {
                    throw new ServiceException("S3 需填写 endpoint 与 bucket");
                }
                if (!StringUtils.hasText(c.accessKey) || !StringUtils.hasText(c.secretKey)) {
                    throw new ServiceException("S3 需填写 accessKey / secretKey（或后续改 env）");
                }
                r.put("ok", true);
                r.put("message", "S3 配置项齐全（本机未实际连远端，启用后上传将走 S3 实现/或提示未实现）");
                r.put("endpoint", c.endpoint);
                r.put("bucket", c.bucketName);
            } else {
                throw new ServiceException("不支持的 provider: " + c.provider);
            }
        } catch (ServiceException e) {
            r.put("ok", false);
            r.put("message", e.getMessage());
        } catch (Exception e) {
            r.put("ok", false);
            r.put("message", e.getMessage());
        }
        return r;
    }

    public Path localPath(SysStorageConfigEntity c) {
        String bucket = StringUtils.hasText(c.bucketName) ? c.bucketName : "files";
        String prefix = c.objectPrefix == null ? "" : c.objectPrefix.replaceAll("^/+|/+$", "");
        Path root = Paths.get(getLocalRoot(), c.storageName, bucket);
        if (StringUtils.hasText(prefix)) root = root.resolve(prefix);
        return root.normalize();
    }

    private void ensureLocalDir(SysStorageConfigEntity c) {
        if (c == null || !"local".equalsIgnoreCase(c.provider)) return;
        try {
            Files.createDirectories(localPath(c));
        } catch (Exception e) {
            throw new ServiceException("创建本地存储目录失败: " + e.getMessage());
        }
    }

    private Map<String, Object> toVo(SysStorageConfigEntity c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("storageId", c.storageId);
        m.put("storageName", c.storageName);
        m.put("provider", c.provider);
        m.put("endpoint", c.endpoint);
        m.put("region", c.region);
        m.put("bucketName", c.bucketName);
        m.put("publicRead", c.publicRead);
        m.put("presignExpireMinutes", c.presignExpireMinutes);
        m.put("pathStyle", c.pathStyle);
        m.put("publicBaseUrl", c.publicBaseUrl);
        m.put("objectPrefix", c.objectPrefix);
        m.put("hasSecret", StringUtils.hasText(c.accessKey) && StringUtils.hasText(c.secretKey));
        m.put("isActive", Boolean.TRUE.equals(c.isActive));
        m.put("remark", c.remark);
        m.put("createTime", c.createTime);
        if ("local".equalsIgnoreCase(c.provider)) {
            m.put("localPath", localPath(c).toString());
        }
        return m;
    }

    private static String expandHome(String p) {
        if (p != null && p.startsWith("~")) {
            return System.getProperty("user.home") + p.substring(1);
        }
        return p;
    }
}
