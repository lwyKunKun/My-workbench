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

/** 对象存储配置管理：local 本机盘与 s3 兼容云存储（阿里云 OSS / COS / MinIO / R2）。 */
@Service
public class StorageService {
    private final SysStorageConfigJpa configs;
    private final OssS3ClientManager s3;

    @Value("${workbench.oss.local-root:${user.home}/Documents/workbench-oss}")
    private String localRoot;

    public StorageService(SysStorageConfigJpa configs, OssS3ClientManager s3) {
        this.configs = configs;
        this.s3 = s3;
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
            m.put("message", "未启用任何存储，上传将回落 local-default");
            return m;
        }
        m.put("configured", true);
        m.put("storageId", c.storageId);
        m.put("storageName", c.storageName);
        m.put("provider", c.provider);
        m.put("bucketName", c.bucketName);
        m.put("endpoint", c.endpoint);
        m.put("publicRead", c.publicRead);
        m.put("presignExpireMinutes", c.presignExpireMinutes);
        m.put("localRoot", "local".equalsIgnoreCase(c.provider) ? getLocalRoot() : null);
        m.put("localPath", "local".equalsIgnoreCase(c.provider) ? localPath(c).toString() : null);
        return m;
    }

    public SysStorageConfigEntity requireActive() {
        return configs.findFirstByIsActiveTrue()
                .orElseGet(() -> configs.findByStorageName("local-default")
                        .orElseThrow(() -> new ServiceException("未配置对象存储，请在「对象存储」新增并启用")));
    }

    @Transactional
    public void add(SysStorageConfigEntity e) {
        e.storageName = n(e.storageName);
        validateStorageName(e.storageName);
        if (configs.existsByStorageName(e.storageName)) throw new ServiceException("存储名称已存在");
        e.provider = normalizeProvider(e.provider);
        if (e.accessKey != null) e.accessKey = e.accessKey.trim();
        e.createTime = Instant.now();
        try { e.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        normalizeAndValidate(e);
        e.isActive = Boolean.TRUE.equals(e.isActive);
        if (e.isActive) configs.clearActive();
        configs.save(e);
        ensureLocalDir(e);
    }

    @Transactional
    public void update(SysStorageConfigEntity e) {
        if (e.storageId == null) throw new ServiceException("storageId 必填");
        SysStorageConfigEntity db = configs.findById(e.storageId)
                .orElseThrow(() -> new ServiceException("存储配置不存在"));
        if (e.provider != null) db.provider = normalizeProvider(e.provider);
        if (e.endpoint != null) db.endpoint = e.endpoint;
        if (e.region != null) db.region = e.region;
        if (e.bucketName != null) db.bucketName = e.bucketName;
        if (e.publicRead != null) db.publicRead = e.publicRead;
        if (e.presignExpireMinutes != null) db.presignExpireMinutes = e.presignExpireMinutes;
        if (e.pathStyle != null) db.pathStyle = e.pathStyle;
        if (e.publicBaseUrl != null) db.publicBaseUrl = e.publicBaseUrl;
        if (e.objectPrefix != null) db.objectPrefix = e.objectPrefix;
        if (e.accessKey != null) db.accessKey = e.accessKey;
        if (e.secretKey != null && !e.secretKey.isBlank()) db.secretKey = e.secretKey.trim(); // 空则不改密
        if (e.remark != null) db.remark = e.remark;
        normalizeAndValidate(db);
        if (Boolean.TRUE.equals(e.isActive) && !Boolean.TRUE.equals(db.isActive)) {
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
        // 启用前做字段级校验，避免启用一个缺 AK/SK 的残缺配置导致后续上传全挂
        if ("s3".equalsIgnoreCase(c.provider)) s3.validateForRemote(c);
        configs.clearActive();
        c.isActive = true;
        configs.save(c);
        ensureLocalDir(c);
    }

    public Map<String, Object> test(Long id) {
        SysStorageConfigEntity c = configs.findById(id)
                .orElseThrow(() -> new ServiceException("存储配置不存在"));
        return doTest(c);
    }

    /** 测试弹窗里尚未保存的配置；secretKey 留空时按 storageId 回填库内已存密钥 */
    public Map<String, Object> testUnsaved(SysStorageConfigEntity body) {
        SysStorageConfigEntity merged = body.storageId != null
                ? configs.findById(body.storageId).map(this::copy).orElseGet(SysStorageConfigEntity::new)
                : new SysStorageConfigEntity();
        if (StringUtils.hasText(body.storageName)) merged.storageName = body.storageName.trim();
        if (!StringUtils.hasText(merged.storageName)) merged.storageName = "test";
        if (body.provider != null) merged.provider = body.provider;
        if (body.endpoint != null) merged.endpoint = body.endpoint;
        if (body.region != null) merged.region = body.region;
        if (body.bucketName != null) merged.bucketName = body.bucketName;
        if (body.publicRead != null) merged.publicRead = body.publicRead;
        if (body.presignExpireMinutes != null) merged.presignExpireMinutes = body.presignExpireMinutes;
        if (body.pathStyle != null) merged.pathStyle = body.pathStyle;
        if (body.publicBaseUrl != null) merged.publicBaseUrl = body.publicBaseUrl;
        if (body.objectPrefix != null) merged.objectPrefix = body.objectPrefix;
        if (body.accessKey != null) merged.accessKey = body.accessKey;
        if (StringUtils.hasText(body.secretKey)) merged.secretKey = body.secretKey.trim();
        return doTest(merged);
    }

    private Map<String, Object> doTest(SysStorageConfigEntity c) {
        c.provider = normalizeProvider(c.provider);
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("storageName", c.storageName);
        r.put("provider", c.provider);
        long t0 = System.currentTimeMillis();
        try {
            if ("local".equals(c.provider)) {
                Path root = localPath(c);
                Files.createDirectories(root);
                Path probe = root.resolve(".wb-oss-probe");
                Files.writeString(probe, "ok-" + Instant.now());
                String read = Files.readString(probe);
                Files.deleteIfExists(probe);
                r.put("ok", true);
                r.put("latencyMs", System.currentTimeMillis() - t0);
                r.put("message", "本地目录读写正常：" + root + " · probe=" + read);
                r.put("path", root.toString());
            } else {
                Map<String, Object> remote = s3.probe(c);
                return remote;
            }
        } catch (Exception e) {
            r.put("ok", false);
            r.put("latencyMs", System.currentTimeMillis() - t0);
            r.put("message", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
        }
        return r;
    }

    public Path localPath(SysStorageConfigEntity c) {
        String bucket = StringUtils.hasText(c.bucketName) ? c.bucketName.trim() : "files";
        String prefix = cleanPrefix(c.objectPrefix);
        Path base = Paths.get(getLocalRoot(), c.storageName, bucket);
        Path root = prefix.isEmpty() ? base : base.resolve(prefix);
        root = root.normalize();
        Path storageRoot = Paths.get(getLocalRoot(), c.storageName).normalize();
        if (!root.startsWith(storageRoot)) throw new ServiceException("本地存储目录不能越界");
        return root;
    }

    /** 统一规范化与校验（新增/保存后完整配置） */
    private void normalizeAndValidate(SysStorageConfigEntity e) {
        e.provider = normalizeProvider(e.provider);
        e.storageName = n(e.storageName);
        validateStorageName(e.storageName);
        if (e.bucketName == null) e.bucketName = "files";
        e.bucketName = e.bucketName.trim();
        e.objectPrefix = cleanPrefix(e.objectPrefix);
        e.publicBaseUrl = e.publicBaseUrl == null ? "" : e.publicBaseUrl.trim().replaceAll("/+$", "");
        e.presignExpireMinutes = clampMinutes(e.presignExpireMinutes);
        if (e.pathStyle == null) e.pathStyle = false;
        if (e.publicRead == null) e.publicRead = "local".equals(e.provider);
        if (e.accessKey == null) e.accessKey = "";
        if (e.secretKey == null) e.secretKey = "";
        if ("local".equals(e.provider)) {
            if (e.bucketName.isEmpty()) e.bucketName = "files";
            if (e.bucketName.contains("..") || e.bucketName.contains("/") || e.bucketName.contains("\\")) {
                throw new ServiceException("本地 bucket/目录名不能包含 / 或 ..");
            }
            localPath(e); // 触发路径越界校验
        } else {
            s3.validateForRemote(e);
            if ((e.objectPrefix + " ").length() > 160) {
                throw new ServiceException("目录前缀过长，请控制在 150 个字符以内");
            }
        }
    }

    private static int clampMinutes(Integer m) {
        int v = m == null ? 120 : m;
        return Math.min(OssS3ClientManager.MAX_PRESIGN_MINUTES, Math.max(1, v));
    }

    private static String normalizeProvider(String p) {
        String v = n(p).toLowerCase();
        if (v.isEmpty()) return "local";
        if ("oss".equals(v) || "aliyun".equals(v) || "minio".equals(v) || "cos".equals(v)) return "s3";
        if ("local".equals(v) || "s3".equals(v)) return v;
        throw new ServiceException("不支持的存储类型: " + p + "（支持 local 或 s3）");
    }

    private static void validateStorageName(String name) {
        if (!StringUtils.hasText(name)) throw new ServiceException("存储名称必填");
        if (name.length() > 64 || !name.matches("[\\w\\u4e00-\\u9fa5-]+")) {
            throw new ServiceException("存储名称仅支持中英文、数字、下划线和短横线（64 字符内）");
        }
    }

    private static String cleanPrefix(String prefix) {
        String p = prefix == null ? "" : prefix.trim().replace('\\', '/').replaceAll("^/+|/+$", "");
        if (p.isEmpty()) return "";
        for (String seg : p.split("/")) {
            if (seg.equals("..") || seg.isEmpty()) throw new ServiceException("目录前缀不能包含 .. 或空目录段");
        }
        return p;
    }

    private SysStorageConfigEntity copy(SysStorageConfigEntity src) {
        SysStorageConfigEntity d = new SysStorageConfigEntity();
        d.storageId = src.storageId;
        d.storageName = src.storageName;
        d.provider = src.provider;
        d.endpoint = src.endpoint;
        d.region = src.region;
        d.bucketName = src.bucketName;
        d.publicRead = src.publicRead;
        d.presignExpireMinutes = src.presignExpireMinutes;
        d.pathStyle = src.pathStyle;
        d.publicBaseUrl = src.publicBaseUrl;
        d.objectPrefix = src.objectPrefix;
        d.accessKey = src.accessKey;
        d.secretKey = src.secretKey;
        d.isActive = src.isActive;
        d.remark = src.remark;
        d.createBy = src.createBy;
        d.createTime = src.createTime;
        return d;
    }

    private void ensureLocalDir(SysStorageConfigEntity c) {
        if (c == null || !"local".equalsIgnoreCase(c.provider)) return;
        try {
            Files.createDirectories(localPath(c));
        } catch (ServiceException e) {
            throw e;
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
        m.put("accessKey", c.accessKey == null ? "" : c.accessKey);
        m.put("hasSecret", StringUtils.hasText(c.secretKey));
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

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
