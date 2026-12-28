package com.workbench.api.admin;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysStorageConfigEntity;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * S3 协议客户端管理：兼容阿里云 OSS、腾讯云 COS、MinIO、Cloudflare R2 等。
 * 按配置指纹缓存 S3Client / S3Presigner，配置改动后自动重建，避免连接池泄漏。
 */
@Component
public class OssS3ClientManager {
    /** 预签名最长有效期 7 天（SigV4 上限） */
    public static final int MAX_PRESIGN_MINUTES = 10080;
    private static final int DEFAULT_PRESIGN_MINUTES = 120;

    private final Map<Long, Cached> cache = new ConcurrentHashMap<>();

    private static final class Cached {
        final String fingerprint;
        final S3Client client;
        final S3Presigner presigner;

        Cached(String fingerprint, S3Client client, S3Presigner presigner) {
            this.fingerprint = fingerprint;
            this.client = client;
            this.presigner = presigner;
        }

        void close() {
            try { client.close(); } catch (Exception ignored) {}
            try { presigner.close(); } catch (Exception ignored) {}
        }
    }

    public void putObject(SysStorageConfigEntity cfg, String key, byte[] bytes, String contentType) {
        try {
            PutObjectRequest req = PutObjectRequest.builder()
                    .bucket(cfg.bucketName)
                    .key(key)
                    .contentType(StringUtils.hasText(contentType) ? contentType : "application/octet-stream")
                    .build();
            client(cfg).putObject(req, RequestBody.fromBytes(bytes));
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("上传对象存储失败：" + describeError(e));
        }
    }

    public ResponseInputStream<GetObjectResponse> openStream(SysStorageConfigEntity cfg, String key, String range) {
        try {
            GetObjectRequest.Builder b = GetObjectRequest.builder().bucket(cfg.bucketName).key(key);
            if (StringUtils.hasText(range)) b.range(range.trim());
            return client(cfg).getObject(b.build());
        } catch (Exception e) {
            throw new ServiceException("读取云存储文件失败：" + describeError(e));
        }
    }

    public void deleteObject(SysStorageConfigEntity cfg, String key) {
        try {
            client(cfg).deleteObject(DeleteObjectRequest.builder().bucket(cfg.bucketName).key(key).build());
        } catch (Exception ignored) {
            // 远端对象可能已不存在，不阻断本地记录清理
        }
    }

    /** 公共读直链（优先 publicBaseUrl / CDN 域名） */
    public String publicUrl(SysStorageConfigEntity cfg, String key) {
        String encoded = encodeKey(key);
        if (StringUtils.hasText(cfg.publicBaseUrl)) {
            return stripSlash(cfg.publicBaseUrl.trim()) + "/" + encoded;
        }
        // pathStyle：endpoint 为裸域名，需手动补 bucket 路径段；
        // 虚拟主机风格：endpoint(cfg,true) 返回的域名里已拼入 bucket，直接接 key，
        // 否则会出现 bucket 既在域名又在路径的双重拼接导致 404
        if (Boolean.TRUE.equals(cfg.pathStyle)) {
            return endpoint(cfg, true) + "/" + encodeSegment(cfg.bucketName) + "/" + encoded;
        }
        return endpoint(cfg, true) + "/" + encoded;
    }

    public String endpoint(SysStorageConfigEntity cfg, boolean virtualHosted) {
        String ep = cfg.endpoint == null ? "" : stripSlash(cfg.endpoint.trim());
        if (virtualHosted && !Boolean.TRUE.equals(cfg.pathStyle)) {
            try {
                URI u = URI.create(ep);
                String host = u.getHost();
                if (host != null && !host.startsWith(cfg.bucketName + ".")) {
                    String authority = cfg.bucketName + "." + host + (u.getPort() > 0 ? ":" + u.getPort() : "");
                    String prefix = u.getScheme() + "://" + authority;
                    return prefix + (StringUtils.hasText(u.getPath()) ? stripSlash(u.getPath()) : "");
                }
            } catch (Exception ignored) {
            }
        }
        return ep;
    }

    /** 私有读临时链接（可指定下载文件名，让 window.open 直接触发另存为） */
    public String presignedGetUrl(SysStorageConfigEntity cfg, String key, String downloadName) {
        int minutes = resolveExpireMinutes(cfg);
        try {
            GetObjectRequest.Builder b = GetObjectRequest.builder().bucket(cfg.bucketName).key(key);
            if (StringUtils.hasText(downloadName)) {
                b.responseContentDisposition(contentDisposition("attachment", downloadName));
            }
            GetObjectPresignRequest req = GetObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofMinutes(minutes))
                    .getObjectRequest(b.build())
                    .build();
            return presigner(cfg).presignGetObject(req).url().toString();
        } catch (Exception e) {
            throw new ServiceException("生成访问链接失败：" + describeError(e));
        }
    }

    public int resolveExpireMinutes(SysStorageConfigEntity cfg) {
        Integer m = cfg == null ? null : cfg.presignExpireMinutes;
        int v = m == null ? DEFAULT_PRESIGN_MINUTES : m;
        return Math.min(MAX_PRESIGN_MINUTES, Math.max(1, v));
    }

    /** 真实「写入 → 读回校验 → 删除」探针测试 */
    public Map<String, Object> probe(SysStorageConfigEntity cfg) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("storageName", cfg.storageName);
        r.put("provider", cfg.provider);
        r.put("endpoint", cfg.endpoint);
        r.put("bucket", cfg.bucketName);
        long t0 = System.currentTimeMillis();
        String prefix = cfg.objectPrefix == null ? "" : cfg.objectPrefix.replaceAll("^/+|/+$", "");
        String probeKey = (prefix.isEmpty() ? "" : prefix + "/")
                + ".workbench-probe-" + UUID.randomUUID().toString().replace("-", "") + ".txt";
        byte[] data = ("workbench-oss-probe-" + System.currentTimeMillis()).getBytes(StandardCharsets.UTF_8);
        boolean uploaded = false;
        try {
            validateForRemote(cfg);
            S3Client c = transientClient(cfg);
            try {
                c.putObject(PutObjectRequest.builder()
                                .bucket(cfg.bucketName).key(probeKey)
                                .contentType("text/plain; charset=utf-8").build(),
                        RequestBody.fromBytes(data));
                uploaded = true;
                byte[] back = c.getObjectAsBytes(GetObjectRequest.builder()
                        .bucket(cfg.bucketName).key(probeKey).build()).asByteArray();
                if (!Arrays.equals(data, back)) {
                    r.put("ok", false);
                    r.put("message", "读回内容不一致，请检查存储网关/代理是否正常");
                    return r;
                }
            } finally {
                try {
                    c.deleteObject(DeleteObjectRequest.builder().bucket(cfg.bucketName).key(probeKey).build());
                } catch (Exception ignored) {
                }
                c.close();
            }
            long ms = System.currentTimeMillis() - t0;
            r.put("ok", true);
            r.put("latencyMs", ms);
            r.put("message", "连通成功：写入 → 读回 → 删除全部通过（耗时 " + ms + " ms，Bucket=" + cfg.bucketName + "）");
            return r;
        } catch (Exception e) {
            r.put("ok", false);
            r.put("latencyMs", System.currentTimeMillis() - t0);
            r.put("message", describeError(e));
            return r;
        } finally {
            if (uploaded) {
                // 兜底已在 finally 删除；此处无需重复
            }
        }
    }

    /** 校验 S3 远端配置完整性（合并 secretKey 后调用） */
    public void validateForRemote(SysStorageConfigEntity cfg) {
        normalizeEndpointAndRegion(cfg);
        if (!StringUtils.hasText(cfg.endpoint)) {
            throw new ServiceException("Endpoint 必填，例如阿里云 OSS：https://oss-cn-hangzhou.aliyuncs.com");
        }
        if (!StringUtils.hasText(cfg.bucketName) || cfg.bucketName.trim().matches(".*\\s+.*")
                || cfg.bucketName.contains("/")) {
            throw new ServiceException("Bucket 名称不合法（不能为空、不能包含空格或 /）");
        }
        if (!StringUtils.hasText(cfg.accessKey) || !StringUtils.hasText(cfg.secretKey)) {
            throw new ServiceException("AccessKey ID 与 AccessKey Secret 必填");
        }
    }

    /** 规范化 endpoint（补协议、去末尾斜杠、剥掉误粘的 bucket 域名前缀）并推导 region */
    public void normalizeEndpointAndRegion(SysStorageConfigEntity cfg) {
        if (cfg.endpoint != null) {
            String ep = cfg.endpoint.trim();
            if (!ep.isEmpty() && !ep.startsWith("http://") && !ep.startsWith("https://")) {
                ep = "https://" + ep;
            }
            ep = stripSlash(ep);
            cfg.endpoint = ep;
        }
        if (StringUtils.hasText(cfg.endpoint) && StringUtils.hasText(cfg.bucketName)) {
            try {
                URI u = URI.create(cfg.endpoint);
                String host = u.getHost();
                String b = cfg.bucketName.trim();
                // 兼容用户直接粘贴 https://bucket.oss-cn-xxx.aliyuncs.com 控制台域名
                if (host != null && host.startsWith(b + ".")) {
                    host = host.substring(b.length() + 1);
                    String rebuilt = u.getScheme() + "://" + host + (u.getPort() > 0 ? ":" + u.getPort() : "")
                            + (StringUtils.hasText(u.getPath()) ? stripSlash(u.getPath()) : "");
                    cfg.endpoint = rebuilt;
                }
            } catch (Exception ignored) {
            }
        }
        String derived = deriveRegion(cfg.endpoint);
        String r = cfg.region == null ? "" : cfg.region.trim();
        if (r.isEmpty() || ("us-east-1".equals(r) && derived != null)) {
            cfg.region = derived != null ? derived : "us-east-1";
        } else {
            cfg.region = r;
        }
        cfg.bucketName = cfg.bucketName == null ? "" : cfg.bucketName.trim();
        if (cfg.accessKey != null) cfg.accessKey = cfg.accessKey.trim();
    }

    public String deriveRegion(String endpoint) {
        if (endpoint == null) return null;
        String[][] patterns = {
                {"oss-([a-z0-9-]+)\\.aliyuncs\\.com", null},
                {"cos\\.([a-z0-9-]+)\\.myqcloud\\.com", null},
                {"s3[.-]([a-z0-9-]+)\\.amazonaws\\.com", null},
                {"([a-z0-9-]+)\\.r2\\.cloudflarestorage\\.com", null},
        };
        for (String[] p : patterns) {
            Matcher m = Pattern.compile(p[0]).matcher(endpoint);
            if (m.find()) return m.group(1);
        }
        return null;
    }

    private S3Client client(SysStorageConfigEntity cfg) {
        Cached c = cached(cfg);
        return c.client;
    }

    private S3Presigner presigner(SysStorageConfigEntity cfg) {
        Cached c = cached(cfg);
        return c.presigner;
    }

    private Cached cached(SysStorageConfigEntity cfg) {
        Long id = cfg.storageId;
        if (id == null) return null; // 未落库配置请走 probe 临时客户端
        String fp = fingerprint(cfg);
        Cached exist = cache.get(id);
        if (exist != null && exist.fingerprint.equals(fp)) return exist;
        synchronized (cache) {
            exist = cache.get(id);
            if (exist != null && exist.fingerprint.equals(fp)) return exist;
            Cached created = buildCached(fp, cfg);
            cache.put(id, created);
            if (exist != null) exist.close();
            return created;
        }
    }

    /** 探测未保存配置用：独立构建、用完即关 */
    private S3Client transientClient(SysStorageConfigEntity cfg) {
        return buildClient(cfg, Boolean.TRUE.equals(cfg.pathStyle));
    }

    private Cached buildCached(String fp, SysStorageConfigEntity cfg) {
        boolean pathStyle = Boolean.TRUE.equals(cfg.pathStyle);
        S3Client client = buildClient(cfg, pathStyle);
        S3Configuration sc = S3Configuration.builder().pathStyleAccessEnabled(pathStyle).build();
        String region = StringUtils.hasText(cfg.region) ? cfg.region.trim() : "us-east-1";
        S3Presigner presigner = S3Presigner.builder()
                .endpointOverride(URI.create(cfg.endpoint.trim()))
                .region(Region.of(region))
                .credentialsProvider(credentials(cfg))
                .serviceConfiguration(sc)
                .build();
        return new Cached(fp, client, presigner);
    }

    private S3Client buildClient(SysStorageConfigEntity cfg, boolean pathStyle) {
        S3Configuration sc = S3Configuration.builder()
                .pathStyleAccessEnabled(pathStyle)
                .chunkedEncodingEnabled(false)
                .build();
        String region = StringUtils.hasText(cfg.region) ? cfg.region.trim() : "us-east-1";
        return S3Client.builder()
                .endpointOverride(URI.create(cfg.endpoint.trim()))
                .region(Region.of(region))
                .credentialsProvider(credentials(cfg))
                .serviceConfiguration(sc)
                // SDK 2.30+ 默认流式 trailer 校验和部分 S3 兼容服务不兼容，改为按需校验
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .overrideConfiguration(o -> o
                        .apiCallTimeout(Duration.ofMinutes(5))
                        .apiCallAttemptTimeout(Duration.ofMinutes(2)))
                .build();
    }

    private StaticCredentialsProvider credentials(SysStorageConfigEntity cfg) {
        return StaticCredentialsProvider.create(
                AwsBasicCredentials.create(n(cfg.accessKey), n(cfg.secretKey)));
    }

    private String fingerprint(SysStorageConfigEntity cfg) {
        return String.join("|", n(cfg.endpoint), n(cfg.region), n(cfg.bucketName),
                String.valueOf(cfg.pathStyle), n(cfg.accessKey), n(cfg.secretKey));
    }

    /** 把常见 S3/OSS 报错翻译成可执行的中文排查建议 */
    public String describeError(Throwable e) {
        if (e instanceof ServiceException se) return se.getMessage();
        Throwable cur = e;
        while (cur != null) {
            if (cur instanceof S3Exception s3e) {
                String code = s3e.awsErrorDetails() != null && s3e.awsErrorDetails().errorCode() != null
                        ? s3e.awsErrorDetails().errorCode() : "";
                String msg = s3e.awsErrorDetails() != null && s3e.awsErrorDetails().errorMessage() != null
                        ? s3e.awsErrorDetails().errorMessage() : s3e.getMessage();
                int status = s3e.statusCode();
                switch (code) {
                    case "InvalidAccessKeyId":
                        return "AccessKey ID 无效（InvalidAccessKeyId）：请核对 AK 是否完整、对应账号或 RAM 用户是否已启用";
                    case "SignatureDoesNotMatch":
                        return "签名不匹配（SignatureDoesNotMatch）：SecretKey 有误，或 Region 与 Bucket 所在地域不一致";
                    case "AccessDenied":
                    case "AllAccessDisabled":
                        return "权限不足（AccessDenied）：请确认该 AK 拥有此 Bucket 的读写权限，且 Bucket 策略 / 跨域或防盗链规则未拦截（原信息：" + msg + "）";
                    case "NoSuchBucket":
                        return "Bucket 不存在（NoSuchBucket）：请核对 Bucket 名称与地域（Endpoint）是否对应";
                    case "PermanentRedirect":
                    case "TemporaryRedirect":
                    case "AuthorizationHeaderMalformed":
                        return "Endpoint 地域与 Bucket 实际地域不一致（" + code + "）：请到 OSS 控制台查看 Bucket 的外网 Endpoint 和 Region 后修正（" + msg + "）";
                    case "InvalidBucketName":
                        return "Bucket 名称不合法：" + msg;
                    default:
                        if (status == 301 || status == 307) {
                            return "Endpoint 地域不正确（HTTP " + status + " 重定向）：请检查 Bucket 所在地域对应的 Endpoint";
                        }
                        if (status == 403) {
                            return "访问被拒绝（HTTP 403）：请检查 AK/SK、Bucket 读写权限或防盗链/IP 白名单";
                        }
                        if (status == 404) {
                            return "资源不存在（HTTP 404）：请检查 Bucket 名称是否正确";
                        }
                        return "远端返回错误（HTTP " + status + (code.isEmpty() ? "" : " " + code) + "）：" + msg;
                }
            }
            cur = cur.getCause();
        }
        if (e instanceof SdkClientException || e.getCause() instanceof java.io.IOException) {
            String m = rootMessage(e);
            return "网络连接失败：" + m + "。请检查 Endpoint 是否可从服务器（Docker 容器）访问；若用本机 MinIO，Docker 内请填宿主机可达地址而非容器内 localhost";
        }
        return rootMessage(e);
    }

    private static String rootMessage(Throwable e) {
        Throwable cur = e;
        String last = e.getMessage();
        while (cur != null) {
            if (cur.getMessage() != null && !cur.getMessage().isBlank()) last = cur.getMessage();
            cur = cur.getCause();
        }
        return last == null ? e.getClass().getSimpleName() : last;
    }

    public static String contentDisposition(String type, String filename) {
        String name = filename == null || filename.isBlank() ? "file" : filename.replace("\"", "");
        String fallback = name.replaceAll("[^\\x20-\\x7E]", "_");
        String encoded = URLEncoder.encode(name, StandardCharsets.UTF_8)
                .replace("+", "%20").replace("*", "%2A");
        return type + "; filename=\"" + fallback + "\"; filename*=UTF-8''" + encoded;
    }

    public static String encodeKey(String key) {
        String[] parts = key.split("/", -1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(encodeSegment(parts[i]));
        }
        return sb.toString();
    }

    private static String encodeSegment(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8)
                .replace("+", "%20");
    }

    private static String stripSlash(String s) {
        String r = s;
        while (r.endsWith("/")) r = r.substring(0, r.length() - 1);
        return r;
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
