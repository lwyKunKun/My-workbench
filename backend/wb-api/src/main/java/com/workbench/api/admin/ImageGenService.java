package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.AiModelEntity;
import com.workbench.infra.ai.AiModelJpa;
import com.workbench.infra.ai.AiProviderEntity;
import com.workbench.infra.ai.AiProviderJpa;
import com.workbench.infra.m4.ImageTaskEntity;
import com.workbench.infra.m4.ImageTaskJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * AI 绘画（对齐 personal-work imagegen；一期 openai-image 协议）：
 * 任务一图一行共享 batch_no；生成后下载转存 sys_oss，画廊展示 OSS 地址。
 * 供应商密钥从 credential_key 的 env:XXX 环境变量读取，未配置时任务 failed 并保留原因。
 */
@Service
public class ImageGenService {

    /** 一期支持的协议：OpenAI images/generations 兼容（zhipu CogView / volc 方舟 / 新版均同形） */
    public static final String PROTOCOL_OPENAI_IMAGE = "openai-image";

    private final ImageTaskJpa tasks;
    private final AiModelJpa models;
    private final AiProviderJpa providers;
    private final OssFileService oss;
    private final com.workbench.infra.sys.SysOssJpa ossRepo;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(20))
            .build();

    public ImageGenService(ImageTaskJpa tasks, AiModelJpa models, AiProviderJpa providers, OssFileService oss,
                           com.workbench.infra.sys.SysOssJpa ossRepo) {
        this.tasks = tasks;
        this.models = models;
        this.providers = providers;
        this.oss = oss;
        this.ossRepo = ossRepo;
    }

    /** 工作台模型下拉：image 类型启用模型 + spec 解析（sizes/defaultSize/maxCount） */
    public List<Map<String, Object>> imageOptions() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AiModelEntity m : models.findByModelTypeAndStatusOrderBySortOrderAscIdAsc("image", Constants.NORMAL)) {
            Map<String, Object> o = new java.util.LinkedHashMap<>();
            o.put("id", m.id);
            o.put("displayName", m.displayName);
            o.put("providerCode", m.providerCode);
            o.put("modelKey", m.modelKey);
            o.put("spec", m.spec);
            out.add(o);
        }
        return out;
    }

    /** 同步生成：count 张图各自一行任务（绘画一般 5~30s/张；一期串行） */
    public List<ImageTaskEntity> generate(Long modelId, String prompt, String size, int count, String by) {
        if (!StringUtils.hasText(prompt)) throw new ServiceException("提示词必填");
        int n = Math.min(Math.max(count, 1), 4);
        AiModelEntity model = models.findById(modelId)
                .orElseThrow(() -> new ServiceException("模型不存在"));
        if (!"image".equals(model.modelType)) throw new ServiceException("所选模型不是绘画类型");
        if (!"0".equals(model.status)) throw new ServiceException("模型已停用");
        AiProviderEntity provider = providers.findByCode(model.providerCode)
                .orElseThrow(() -> new ServiceException("模型供应商不存在"));
        if (!PROTOCOL_OPENAI_IMAGE.equals(provider.protocol)) {
            throw new ServiceException("一期仅支持 " + PROTOCOL_OPENAI_IMAGE + " 协议供应商，当前："
                    + provider.protocol);
        }
        String key = resolveCredential(provider.credentialKey);
        if (!StringUtils.hasText(key)) {
            throw new ServiceException("供应商密钥未配置（credential_key=" + provider.credentialKey
                    + "，请在 .env 配置对应环境变量后重启）");
        }
        String effectiveSize = StringUtils.hasText(size) ? size.trim() : defaultSize(model.spec);

        String batchNo = UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        List<ImageTaskEntity> created = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            ImageTaskEntity t = new ImageTaskEntity();
            t.userId = SecurityUtils.getLoginUser().getUserId();
            t.batchNo = batchNo;
            t.modelId = model.id;
            t.providerCode = model.providerCode;
            t.modelKey = model.modelKey;
            t.prompt = prompt;
            t.size = effectiveSize;
            t.status = "processing";
            t.createTime = Instant.now();
            try { t.createBy = by; } catch (Exception ignored) {}
            tasks.save(t);
            created.add(t);
        }

        // 逐张执行（同步；失败写 failed 并保留原因）
        for (ImageTaskEntity t : created) {
            long start = System.currentTimeMillis();
            try {
                String remoteUrl = callImagesApi(provider.baseUrl, key, model.modelKey, prompt, effectiveSize);
                t.remoteUrl = remoteUrl;
                var saved = oss.storeBytes(fileNameFrom(remoteUrl), download(remoteUrl));
                t.ossId = (Long) saved.get("ossId");
                t.ossUrl = (String) saved.get("url");
                t.status = "completed";
            } catch (Exception e) {
                t.status = "failed";
                t.errorMsg = abbreviate(e.getMessage());
            }
            t.elapsedMs = System.currentTimeMillis() - start;
            t.updateTime = Instant.now();
            tasks.save(t);
        }
        return created;
    }

    public TableDataInfo<Map<String, Object>> page(Long userId, String status, String batchNo, String prompt,
                                                   int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 60);
        // 前端 success ↔ 库内 completed 状态映射
        String dbStatus = "success".equals(status) ? "completed" : n(status);
        Page<ImageTaskEntity> page = tasks.search(userId, dbStatus, n(batchNo), n(prompt), PageRequest.of(pn - 1, ps));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (ImageTaskEntity t : page.getContent()) {
            String freshUrl = t.ossUrl;
            String ossKey = "";
            if (t.ossId != null) {
                try {
                    String fresh = oss.freshUrl(t.ossId);
                    if (StringUtils.hasText(fresh)) freshUrl = fresh;
                    var ossEntity = ossRepo.findById(t.ossId).orElse(null);
                    if (ossEntity != null && StringUtils.hasText(ossEntity.fileName)) {
                        ossKey = ossEntity.fileName;
                    }
                } catch (Exception ignored) {
                }
            }
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", t.id);
            m.put("userId", t.userId);
            m.put("batchNo", t.batchNo);
            m.put("modelConfigId", t.modelId);
            m.put("modelId", t.modelId);
            m.put("providerCode", t.providerCode);
            m.put("modelKey", t.modelKey);
            m.put("prompt", t.prompt);
            m.put("size", t.size);
            m.put("status", "completed".equals(t.status) ? "success" : t.status);
            m.put("ossId", t.ossId);
            m.put("ossUrl", freshUrl);
            m.put("ossKey", ossKey);
            m.put("remoteUrl", t.remoteUrl);
            m.put("errorMsg", t.errorMsg);
            m.put("elapsedMs", t.elapsedMs);
            m.put("createTime", t.createTime);
            m.put("updateTime", t.updateTime);
            rows.add(m);
        }
        return TableDataInfo.of(rows, page.getTotalElements());
    }

    @Transactional
    public void delete(Long[] ids) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        for (Long id : ids) {
            tasks.findById(id).ifPresent(t -> {
                if (!t.userId.equals(userId)) throw new ServiceException("无权删除该任务");
                tasks.delete(t);
            });
        }
    }

    // ---------- 内部 ----------

    /** OpenAI images/generations 兼容调用，返回第一张图 URL */
    private String callImagesApi(String baseUrl, String key, String model, String prompt, String size)
            throws Exception {
        String body = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of(
                "model", model, "prompt", prompt, "size", size, "n", 1));
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(stripTrailingSlash(baseUrl) + "/images/generations"))
                .timeout(Duration.ofSeconds(120))
                .header("Authorization", "Bearer " + key)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() != 200) {
            throw new ServiceException("供应商返回 " + resp.statusCode() + "：" + abbreviate(resp.body()));
        }
        var root = new com.fasterxml.jackson.databind.ObjectMapper().readTree(resp.body());
        var data = root.get("data");
        if (data == null || !data.isArray() || data.isEmpty()
                || data.get(0).get("url") == null) {
            throw new ServiceException("供应商未返回图片 URL");
        }
        return data.get(0).get("url").asText();
    }

    private byte[] download(String url) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(60))
                .GET().build();
        HttpResponse<byte[]> resp = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
        if (resp.statusCode() != 200) throw new ServiceException("图片下载失败 HTTP " + resp.statusCode());
        return resp.body();
    }

    private String fileNameFrom(String url) {
        String u = url.split("\\?")[0];
        String name = u.substring(u.lastIndexOf('/') + 1);
        if (name.isBlank() || !name.contains(".")) name = "image-" + System.currentTimeMillis() + ".png";
        return name;
    }

    private String resolveCredential(String credentialKey) {
        if (!StringUtils.hasText(credentialKey)) return null;
        if (credentialKey.startsWith("env:")) return System.getenv(credentialKey.substring(4).trim());
        return credentialKey;
    }

    private String defaultSize(String spec) {
        try {
            var root = new com.fasterxml.jackson.databind.ObjectMapper().readTree(
                    StringUtils.hasText(spec) ? spec : "{}");
            if (root.hasNonNull("defaultSize")) return root.get("defaultSize").asText();
        } catch (Exception ignored) {}
        return "1024x1024";
    }

    private static String stripTrailingSlash(String s) {
        return s != null && s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
    }

    private static String abbreviate(String s) {
        if (s == null) return "";
        return s.length() > 900 ? s.substring(0, 900) : s;
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
