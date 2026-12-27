package com.workbench.api.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.api.websocket.NoticePushService;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.*;
import com.workbench.infra.sys.SysNoticeEntity;
import com.workbench.infra.sys.SysNoticeJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;

/**
 * 供应商新模型监控与推送（模型上新雷达）：
 * 定时轮询各对话供应商官方 /models 接口，与已见记录比对发现新模型 → 落库去重 + 站内 WS 推送 + 可选外部 Webhook 推送；
 * 支持一键加入模型库。首次巡检某供应商时只静默建立基线（存量未接入模型标为 baseline 放入面板，不推送刷屏）。
 */
@Service
public class AiModelWatchService {
    private static final Logger log = LoggerFactory.getLogger(AiModelWatchService.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String LINK_URL = "/admin/models/library?releases=1";
    private static final String SOURCE_PREFIX = "model-release-";

    /** 显式使用 HTTP/1.1，规避部分厂商网关 HTTP/2 偶发 SSL EOF */
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final AiModelWatchConfigJpa configs;
    private final AiModelReleaseJpa releases;
    private final AiProviderJpa providers;
    private final AiModelJpa models;
    private final AiModelCenterService center;
    private final NoticePushService noticePush;
    private final SysNoticeJpa sysNotices;

    private final ReentrantLock runLock = new ReentrantLock();

    public AiModelWatchService(AiModelWatchConfigJpa configs, AiModelReleaseJpa releases,
                               AiProviderJpa providers, AiModelJpa models,
                               AiModelCenterService center, NoticePushService noticePush,
                               SysNoticeJpa sysNotices) {
        this.configs = configs;
        this.releases = releases;
        this.providers = providers;
        this.models = models;
        this.center = center;
        this.noticePush = noticePush;
        this.sysNotices = sysNotices;
    }

    // ---------- 配置与总览 ----------

    public AiModelWatchConfigEntity getOrCreateConfig() {
        return configs.findById(1).orElseGet(() -> {
            AiModelWatchConfigEntity c = new AiModelWatchConfigEntity();
            c.id = 1;
            c.enabled = "1";
            c.intervalHours = 6;
            String defaultCodes = providers.findAll().stream()
                    .filter(p -> "0".equals(p.status) && "openai-chat".equals(p.protocol))
                    .sorted(Comparator.comparing(p -> p.sortOrder == null ? 0 : p.sortOrder))
                    .map(p -> p.code).reduce((a, b) -> a + "," + b).orElse("");
            c.providerCodes = defaultCodes;
            c.lastStatus = "尚未执行过巡检";
            return configs.save(c);
        });
    }

    public Map<String, Object> overview() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("config", configVo(getOrCreateConfig()));
        m.put("unreadCount", releases.countByReadFlag("0"));
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("all", releases.count());
        counts.put("unhandled", releases.countByStatus("new") + releases.countByStatus("baseline"));
        counts.put("imported", releases.countByStatus("imported"));
        counts.put("ignored", releases.countByStatus("ignored"));
        m.put("counts", counts);
        return m;
    }

    private Map<String, Object> configVo(AiModelWatchConfigEntity c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", "1".equals(c.enabled));
        m.put("intervalHours", c.intervalHours);
        m.put("providerCodes", splitCodes(c.providerCodes));
        m.put("baselinedProviders", splitCodes(c.baselinedProviders));
        m.put("webhookUrl", c.webhookUrl == null ? "" : c.webhookUrl);
        m.put("webhookSecretSet", StringUtils.hasText(c.webhookSecret));
        m.put("lastCheckTime", c.lastCheckTime);
        m.put("lastStatus", c.lastStatus);
        return m;
    }

    @Transactional
    public Map<String, Object> updateConfig(Map<String, Object> body) {
        if (body == null) throw new ServiceException("请求体不能为空");
        AiModelWatchConfigEntity c = getOrCreateConfig();
        if (body.get("enabled") != null) {
            Object v = body.get("enabled");
            boolean on = v instanceof Boolean b ? b : "1".equals(String.valueOf(v)) || "true".equals(String.valueOf(v));
            c.enabled = on ? "1" : "0";
        }
        if (body.get("intervalHours") != null) {
            int hours;
            try { hours = Integer.parseInt(String.valueOf(body.get("intervalHours"))); }
            catch (Exception e) { throw new ServiceException("巡检间隔须为整数小时"); }
            if (hours < 1 || hours > 168) throw new ServiceException("巡检间隔需在 1~168 小时之间");
            c.intervalHours = hours;
        }
        if (body.get("providerCodes") != null) {
            c.providerCodes = normalizeCodeList(body.get("providerCodes"));
        }
        if (body.get("webhookUrl") != null) {
            String url = String.valueOf(body.get("webhookUrl")).trim();
            if (url.length() > 512) throw new ServiceException("Webhook 地址过长");
            if (!url.isEmpty() && !url.startsWith("https://") && !url.startsWith("http://")) {
                throw new ServiceException("Webhook 地址需以 https:// 或 http:// 开头");
            }
            c.webhookUrl = url;
        }
        if (Boolean.TRUE.equals(body.get("clearWebhookSecret"))) {
            c.webhookSecret = "";
        } else if (body.get("webhookSecret") != null && StringUtils.hasText(String.valueOf(body.get("webhookSecret")))) {
            String secret = String.valueOf(body.get("webhookSecret")).trim();
            if (secret.length() > 128) throw new ServiceException("Webhook 加签密钥过长");
            c.webhookSecret = secret;
        }
        c.updateTime = Instant.now();
        configs.save(c);
        return overview();
    }

    // ---------- 定时巡检与手动立即检查 ----------

    /** 每分钟轻量 tick，按配置的间隔小时数决定是否真正拉取远端模型目录 */
    @Scheduled(fixedDelay = 60_000, initialDelay = 90_000)
    public void scheduledTick() {
        try {
            AiModelWatchConfigEntity cfg = getOrCreateConfig();
            if (!"1".equals(cfg.enabled) || !StringUtils.hasText(cfg.providerCodes)) return;
            int hours = cfg.intervalHours != null && cfg.intervalHours > 0 ? cfg.intervalHours : 6;
            Instant now = Instant.now();
            if (cfg.lastCheckTime != null && cfg.lastCheckTime.plus(Duration.ofHours(hours)).isAfter(now)) return;
            runCheckQuietly();
        } catch (Exception e) {
            log.warn("模型上新定时巡检异常：{}", e.getMessage());
        }
    }

    private void runCheckQuietly() {
        try { runCheck(); } catch (Exception e) { log.warn("模型上新定时巡检执行失败：{}", e.getMessage()); }
    }

    /** 立即执行一次全量比对巡检（返回本次结果统计与新增记录） */
    public Map<String, Object> runCheck() {
        if (!runLock.tryLock()) throw new ServiceException("正在巡检中，请稍后再试");
        try {
            return doRunCheck();
        } finally {
            runLock.unlock();
        }
    }

    private Map<String, Object> doRunCheck() {
        AiModelWatchConfigEntity cfg = getOrCreateConfig();
        Set<String> selected = new HashSet<>(splitCodes(cfg.providerCodes));
        List<AiProviderEntity> targets = providers.findAll().stream()
                .filter(p -> selected.contains(p.code) && "0".equals(p.status) && "openai-chat".equals(p.protocol))
                .sorted(Comparator.comparing(p -> p.sortOrder == null ? 0 : p.sortOrder))
                .toList();

        Set<String> baselined = new HashSet<>(splitCodes(cfg.baselinedProviders));
        List<Map<String, Object>> providerSummaries = new ArrayList<>();
        List<AiModelReleaseEntity> newlyDiscovered = new ArrayList<>();
        int baselinePendingCount = 0;
        Instant now = Instant.now();

        for (AiProviderEntity p : targets) {
            Map<String, RemoteModel> remote;
            try {
                remote = fetchRemoteModels(p);
            } catch (Exception e) {
                // 拉取失败：不更新基线标记，不影响其他供应商，也不发失败轰炸推送
                String reason = e.getMessage() == null ? "网络异常" : e.getMessage();
                providerSummaries.add(Map.of("providerCode", p.code, "ok", false, "message", reason));
                continue;
            }

            Set<String> localKeys = new HashSet<>(models.findByProviderCodeAndModelType(p.code, "chat")
                    .stream().map(m -> m.modelKey).toList());
            Set<String> seenKeys = new HashSet<>(releases.findModelKeysByProviderCode(p.code));

            if (!baselined.contains(p.code)) {
                // 首次巡检：静默建基线。本地已录入的记 imported，远端有但未接入的记 baseline 放进面板供一键入库
                int pendingAdded = 0;
                for (RemoteModel rm : remote.values()) {
                    if (seenKeys.contains(rm.modelKey)) continue;
                    AiModelReleaseEntity r = buildRelease(p.code, rm);
                    boolean inLocal = localKeys.contains(rm.modelKey);
                    r.status = inLocal ? "imported" : "baseline";
                    r.readFlag = "1";
                    r.firstSeenAt = now;
                    r.readAt = now;
                    if (saveIgnoreDuplicate(r) && !inLocal) pendingAdded++;
                }
                baselinePendingCount += pendingAdded;
                baselined.add(p.code);
                // 每家基线建立后立即持久化，避免后续供应商异常导致已建基线回滚重扫
                cfg.baselinedProviders = String.join(",", baselined);
                configs.save(cfg);
                providerSummaries.add(Map.of("providerCode", p.code, "ok", true, "baselined", true,
                        "remoteCount", remote.size(), "newCount", 0, "baselinePending", pendingAdded,
                        "message", "首次建基线，收录 " + pendingAdded + " 款存量未接入模型（未推送）"));
            } else {
                // 常规增量：远端出现但「本地模型库 ∪ 历史已见记录」中都没有的 model_key → 新发布模型
                Set<String> known = new HashSet<>(seenKeys);
                known.addAll(localKeys);
                List<AiModelReleaseEntity> added = new ArrayList<>();
                for (RemoteModel rm : remote.values()) {
                    if (known.contains(rm.modelKey)) continue;
                    AiModelReleaseEntity r = buildRelease(p.code, rm);
                    r.status = "new";
                    r.readFlag = "0";
                    r.firstSeenAt = now;
                    if (saveIgnoreDuplicate(r)) {
                        added.add(r);
                        known.add(rm.modelKey);
                    }
                }
                newlyDiscovered.addAll(added);
                providerSummaries.add(Map.of("providerCode", p.code, "ok", true, "baselined", false,
                        "remoteCount", remote.size(), "newCount", added.size(),
                        "message", added.isEmpty() ? "正常，无新模型" : "新发现 " + added.size() + " 个新模型"));
            }
        }

        // 新发现模型触发推送：站内逐条推（sourceId 与刷新注水一致可去重），外部 Webhook 合并成一条推
        Map<String, String> providerNames = providerNameMap();
        String webhookError = null;
        if (!newlyDiscovered.isEmpty()) {
            for (AiModelReleaseEntity r : newlyDiscovered) {
                String pname = providerNames.getOrDefault(r.providerCode, r.providerCode);
                String title = pname + " 发布新模型：" + r.displayName;
                saveNoticeRecord(title, buildNoticeBody(r, pname), "model-watch:release:" + r.id);
                noticePush.broadcastNoticeWithLink(title, "1", releaseContent(r), SOURCE_PREFIX + r.id, LINK_URL);
            }
            if (StringUtils.hasText(cfg.webhookUrl)) {
                webhookError = pushToWebhook(cfg.webhookUrl, cfg.webhookSecret,
                        "模型上新提醒（" + newlyDiscovered.size() + " 款）", buildNewModelsText(newlyDiscovered, providerNames));
            }
        }

        int okCount = (int) providerSummaries.stream().filter(s -> Boolean.TRUE.equals(s.get("ok"))).count();
        String summary = buildRunSummary(targets.size(), okCount, providerSummaries, newlyDiscovered.size(), baselinePendingCount, webhookError);
        cfg.lastCheckTime = now;
        cfg.lastStatus = summary.length() > 480 ? summary.substring(0, 480) : summary;
        cfg.updateTime = now;
        configs.save(cfg);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("summary", cfg.lastStatus);
        result.put("checkedCount", targets.size());
        result.put("okCount", okCount);
        result.put("newCount", newlyDiscovered.size());
        result.put("baselineCount", baselinePendingCount);
        result.put("webhookError", webhookError);
        result.put("newReleases", newlyDiscovered.stream().map(r -> vo(r, providerNames)).toList());
        result.put("providerResults", providerSummaries);
        return result;
    }

    private String buildRunSummary(int total, int okCount, List<Map<String, Object>> summaries,
                                   int newCount, int baselineCount, String webhookError) {
        List<String> failParts = new ArrayList<>();
        for (Map<String, Object> s : summaries) {
            if (!Boolean.TRUE.equals(s.get("ok"))) {
                failParts.add(s.get("providerCode") + " 失败(" + s.get("message") + ")");
            }
        }
        StringBuilder sb = new StringBuilder();
        sb.append("检查 ").append(total).append(" 个供应商（成功 ").append(okCount).append("）");
        if (newCount > 0) sb.append("，新发现 ").append(newCount).append(" 个新模型并已推送");
        else sb.append("，无新发布模型");
        if (baselineCount > 0) sb.append("，基线收录 ").append(baselineCount).append(" 款存量未接入");
        if (!failParts.isEmpty()) sb.append("；失败：").append(String.join("、", failParts));
        if (webhookError != null) sb.append("；外部 Webhook 推送失败(").append(webhookError).append(")");
        return sb.toString();
    }

    // ---------- 上新记录查询与操作 ----------

    public TableDataInfo<Map<String, Object>> pageReleases(String status, int pageNum, int pageSize) {
        Page<AiModelReleaseEntity> p = releases.search(status == null ? "" : status,
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        Map<String, String> names = providerNameMap();
        List<Map<String, Object>> rows = p.getContent().stream().map(r -> vo(r, names)).toList();
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    public Map<String, Object> unreadSummary() {
        Map<String, String> names = providerNameMap();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("count", releases.countByReadFlag("0"));
        m.put("rows", releases.findTop20ByReadFlagOrderByFirstSeenAtDescIdDesc("0").stream()
                .map(r -> vo(r, names)).toList());
        return m;
    }

    @Transactional
    public void markRead(List<Long> ids, boolean all) {
        Instant now = Instant.now();
        if (all) {
            for (AiModelReleaseEntity r : releases.findByReadFlag("0")) {
                r.readFlag = "1";
                r.readAt = now;
                releases.save(r);
            }
            return;
        }
        if (ids == null) return;
        for (Long id : ids) {
            if (id == null) continue;
            releases.findById(id).ifPresent(r -> {
                r.readFlag = "1";
                r.readAt = now;
                releases.save(r);
            });
        }
    }

    /** 一键加入模型库（chat 类型，默认开启 Tool Calling，思考档位跟随模型默认） */
    @Transactional
    public Map<String, Object> importRelease(Long id) {
        AiModelReleaseEntity r = releases.findById(id)
                .orElseThrow(() -> new ServiceException("上新记录不存在"));
        if (!providers.findByCode(r.providerCode).isPresent()) {
            throw new ServiceException("所属供应商不存在");
        }
        Optional<AiModelEntity> existing = models.findFirstByProviderCodeAndModelTypeAndModelKey(
                r.providerCode, "chat", r.modelKey);
        Long modelId;
        boolean alreadyExisted = existing.isPresent();
        if (existing.isPresent()) {
            modelId = existing.get().id;
        } else {
            AiModelEntity m = new AiModelEntity();
            m.modelType = "chat";
            m.providerCode = r.providerCode;
            m.modelKey = r.modelKey;
            String name = StringUtils.hasText(r.displayName) ? r.displayName.trim() : r.modelKey;
            m.displayName = name.length() > 60 ? name.substring(0, 60) : name;
            m.spec = "{\"maxTokens\":8192,\"supportsToolCalling\":true}";
            m.status = "0";
            m.sortOrder = models.findAll().stream()
                    .map(x -> x.sortOrder == null ? 0 : x.sortOrder)
                    .max(Integer::compareTo).orElse(0) + 1;
            m.remark = "模型上新监控一键接入";
            center.addModel(m);
            modelId = m.id;
        }
        r.status = "imported";
        r.readFlag = "1";
        r.readAt = Instant.now();
        releases.save(r);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("modelId", modelId);
        out.put("alreadyExisted", alreadyExisted);
        out.put("release", vo(r, providerNameMap()));
        return out;
    }

    @Transactional
    public Map<String, Object> ignoreRelease(Long id) {
        AiModelReleaseEntity r = releases.findById(id)
                .orElseThrow(() -> new ServiceException("上新记录不存在"));
        r.status = "ignored";
        r.readFlag = "1";
        r.readAt = Instant.now();
        releases.save(r);
        return vo(r, providerNameMap());
    }

    /** 测试推送：写入通知公告列表 + 向在线用户发一条测试站内通知；若提供 webhookUrl 则同时测试外部推送 */
    public Map<String, Object> testPush(String webhookUrl, String webhookSecret) {
        String nowSuffix = String.valueOf(System.currentTimeMillis());
        String testBody = "这是一条模型上新监控的测试通知。\n\n"
                + "推送时间：" + Instant.now().atZone(ZoneId.of("Asia/Shanghai")).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")) + "\n"
                + "说明：当你收到这条通知时，说明「通知公告」记录、「通知公告列表展示」与右上角铃铛实时推送均已正常工作。\n"
                + "后续供应商发布新模型时，也会以同样的方式推送到这里。";
        saveNoticeRecord("模型上新测试推送", testBody, "model-watch:test");
        noticePush.broadcastNoticeWithLink("模型上新测试推送", "1",
                "这是一条测试消息：新模型监控的站内推送通道正常，发现新模型时也会这样提醒你。",
                SOURCE_PREFIX + "test-" + nowSuffix, LINK_URL);

        String url = webhookUrl != null ? webhookUrl.trim() : getOrCreateConfig().webhookUrl;
        String secret = webhookSecret != null ? webhookSecret.trim() : getOrCreateConfig().webhookSecret;
        String webhookError = null;
        if (StringUtils.hasText(url)) {
            webhookError = pushToWebhook(url, secret == null ? "" : secret,
                    "模型上新测试推送", "模型上新监控外部 Webhook 测试成功！供应商后续发布新模型时将通过此渠道推送给你。");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("webhookTested", StringUtils.hasText(url));
        out.put("webhookError", webhookError);
        out.put("message", webhookError == null
                ? (StringUtils.hasText(url) ? "站内测试推送与外部 Webhook 测试均已发送" : "站内测试推送已发送（未配置外部 Webhook）")
                : "站内测试推送已发送，但外部 Webhook 失败：" + webhookError);
        return out;
    }

    // ---------- 远端 /models 拉取与元数据解析 ----------

    private record RemoteModel(String modelKey, String displayName, Integer contextLength, String abilitySummary) {}

    private Map<String, RemoteModel> fetchRemoteModels(AiProviderEntity p) throws Exception {
        if (!StringUtils.hasText(p.baseUrl)) throw new ServiceException("未配置 baseUrl");
        String base = p.baseUrl.trim().replaceAll("/+$", "");
        String url = base.endsWith("/models") ? base : base + "/models";
        String apiKey = resolveCredential(p.credentialKey);

        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(20))
                .header("Accept", "application/json")
                .GET();
        if (StringUtils.hasText(apiKey)) rb.header("Authorization", "Bearer " + apiKey);

        HttpResponse<String> resp = HTTP.send(rb.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new ServiceException("HTTP " + resp.statusCode());
        }
        JsonNode root = JSON.readTree(resp.body());
        JsonNode data = root.isArray() ? root : root.path("data");
        if (!data.isArray()) throw new ServiceException("返回结构不含模型数组 data");

        Map<String, RemoteModel> out = new LinkedHashMap<>();
        for (JsonNode node : data) {
            String key = node.path("id").asText("").trim();
            if (key.isEmpty()) continue;
            String dn = firstText(node, "display_name", "name");
            Integer ctx = firstInt(node, "context_length", "context_window");
            if (ctx == null) ctx = firstInt(node.path("limit"), "context");
            out.put(key, new RemoteModel(key, dn == null ? key : dn, ctx, buildAbilitySummary(node)));
        }
        if (out.isEmpty()) throw new ServiceException("远端模型列表为空（可能是接口异常），已跳过防误建基线");
        return out;
    }

    private String resolveCredential(String credentialKey) {
        String ck = credentialKey == null ? "" : credentialKey.trim();
        if (ck.startsWith("env:")) {
            String envName = ck.substring(4).trim();
            String value = System.getenv(envName);
            if (!StringUtils.hasText(value)) throw new ServiceException("密钥环境变量 " + envName + " 未配置");
            return value;
        }
        return ck;
    }

    private static String buildAbilitySummary(JsonNode node) {
        List<String> tags = new ArrayList<>();
        boolean reasoning = node.path("supports_reasoning").asBoolean(false)
                || node.path("think_efforts").path("support").asBoolean(false)
                || (node.path("supports_thinking_type").isTextual()
                    && !Set.of("", "none", "disabled").contains(node.path("supports_thinking_type").asText()))
                || node.path("effort").path("supported_levels").isArray();
        if (reasoning) tags.add("支持思考");
        if (node.path("supports_image_in").asBoolean(false) || hasModality(node, "image")) tags.add("图片输入");
        if (node.path("supports_video_in").asBoolean(false) || hasModality(node, "video")) tags.add("视频输入");
        return String.join(" · ", tags);
    }

    private static boolean hasModality(JsonNode node, String target) {
        JsonNode arr1 = node.path("modalities").path("input");
        JsonNode arr2 = node.path("input_modalities");
        for (JsonNode arr : List.of(arr1, arr2)) {
            if (arr.isArray()) {
                for (JsonNode v : arr) if (target.equals(v.asText())) return true;
            }
        }
        return false;
    }

    private static String firstText(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.path(f);
            if (v.isTextual() && !v.asText().isBlank()) return v.asText().trim();
        }
        return null;
    }

    private static Integer firstInt(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.path(f);
            if (v.isNumber() && v.asInt() > 0) return v.asInt();
        }
        return null;
    }

    // ---------- 外部 Webhook 推送（飞书/企微/钉钉/Bark 自适应，支持钉钉与飞书加签） ----------

    private String pushToWebhook(String url, String secret, String title, String text) {
        try {
            String targetUrl = url.trim();
            Map<String, Object> body = new LinkedHashMap<>();
            if (targetUrl.contains("oapi.dingtalk.com")) {
                body.put("msgtype", "text");
                body.put("text", Map.of("content", text));
                if (StringUtils.hasText(secret)) {
                    long ts = System.currentTimeMillis();
                    String sign = hmacBase64(secret.getBytes(StandardCharsets.UTF_8),
                            (ts + "\n" + secret).getBytes(StandardCharsets.UTF_8), true);
                    targetUrl += (targetUrl.contains("?") ? "&" : "?") + "timestamp=" + ts + "&sign=" + sign;
                }
            } else if (targetUrl.contains("open.feishu.cn") || targetUrl.contains("open.larksuite.com")) {
                body.put("msg_type", "text");
                body.put("content", Map.of("text", text));
                if (StringUtils.hasText(secret)) {
                    String ts = String.valueOf(System.currentTimeMillis() / 1000);
                    // 飞书加签：以 timestamp + "\n" + secret 作为 HMAC 密钥，对空串做 HmacSHA256 再 Base64
                    String sign = hmacBase64((ts + "\n" + secret).getBytes(StandardCharsets.UTF_8), new byte[0], false);
                    body.put("timestamp", ts);
                    body.put("sign", sign);
                }
            } else if (targetUrl.contains("qyapi.weixin.qq.com")) {
                body.put("msgtype", "text");
                body.put("text", Map.of("content", text));
            } else if (targetUrl.contains("api.day.app")) {
                body.put("title", title);
                body.put("body", text);
            } else {
                body.put("title", title);
                body.put("content", text);
                body.put("text", text);
                body.put("source", "workbench-model-watch");
            }

            HttpRequest req = HttpRequest.newBuilder(URI.create(targetUrl))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body), StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return "HTTP " + resp.statusCode();
            }
            // 飞书/钉钉/企微业务错误也返回 HTTP 200，需要看 body 里的 errcode/code
            try {
                JsonNode r = JSON.readTree(resp.body());
                if (r.path("errcode").isNumber() && r.path("errcode").asInt() != 0) {
                    return "errcode=" + r.path("errcode").asInt();
                }
                if (r.path("code").isNumber() && r.path("code").asInt() != 0 && r.path("code").asInt() != 200) {
                    return "code=" + r.path("code").asInt();
                }
            } catch (Exception ignored) {
                // 非 JSON 响应且 HTTP 2xx 视为成功
            }
            return null;
        } catch (Exception e) {
            // 异常信息不带完整 URL（Bark 等地址路径含私有推送 key，防泄露）
            log.warn("模型上新外部 Webhook 推送失败：{}", e.getClass().getSimpleName());
            return e.getClass().getSimpleName();
        }
    }

    private static String hmacBase64(byte[] keyBytes, byte[] data, boolean urlEncode) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(keyBytes, "HmacSHA256"));
        String b64 = Base64.getEncoder().encodeToString(mac.doFinal(data));
        return urlEncode ? URLEncoder.encode(b64, StandardCharsets.UTF_8) : b64;
    }

    private static String buildNewModelsText(List<AiModelReleaseEntity> list, Map<String, String> names) {
        StringBuilder sb = new StringBuilder();
        int i = 1;
        for (AiModelReleaseEntity r : list) {
            sb.append(i++).append(". ").append(names.getOrDefault(r.providerCode, r.providerCode))
                    .append("｜").append(r.displayName).append("（").append(r.modelKey).append("）");
            String extra = extraSummary(r);
            if (!extra.isEmpty()) sb.append(" - ").append(extra);
            sb.append("\n");
        }
        sb.append("\n可前往工作台「模型与供应商 → 模型上新」一键加入模型库。");
        return sb.toString();
    }

    private static String extraSummary(AiModelReleaseEntity r) {
        List<String> parts = new ArrayList<>();
        if (r.contextLength != null && r.contextLength > 0) parts.add(formatContext(r.contextLength) + " 上下文");
        if (StringUtils.hasText(r.abilitySummary)) parts.add(r.abilitySummary);
        return String.join(" · ", parts);
    }

    private static String releaseContent(AiModelReleaseEntity r) {
        String extra = extraSummary(r);
        return "模型 ID：" + r.modelKey + (extra.isEmpty() ? "" : " · " + extra) + "，点击一键加入模型库";
    }

    /** 同步写入 sys_notice（通知公告表），让推送历史在「通知公告」列表中可查询与回看 */
    private void saveNoticeRecord(String title, String content, String remark) {
        try {
            SysNoticeEntity n = new SysNoticeEntity();
            n.noticeTitle = title.length() > 100 ? title.substring(0, 100) : title;
            n.noticeType = "1";
            n.noticeContent = content;
            n.status = "0";
            n.createBy = "模型上新监控";
            n.createTime = Instant.now();
            n.remark = remark;
            sysNotices.save(n);
        } catch (Exception e) {
            // 公告落库失败不阻断原有 WebSocket 铃铛推送
            log.warn("模型上新写入通知公告表失败：{}", e.getMessage());
        }
    }

    private static String buildNoticeBody(AiModelReleaseEntity r, String providerName) {
        StringBuilder sb = new StringBuilder();
        sb.append(providerName).append(" 上架了新模型「").append(r.displayName).append("」。\n\n");
        sb.append("· 厂商模型 ID：").append(r.modelKey).append("\n");
        sb.append("· 所属供应商：").append(providerName).append("（").append(r.providerCode).append("）\n");
        sb.append("· 上下文长度：").append(r.contextLength != null && r.contextLength > 0 ? formatContext(r.contextLength) + " tokens" : "未标注").append("\n");
        sb.append("· 模型能力：").append(StringUtils.hasText(r.abilitySummary) ? r.abilitySummary : "详见厂商文档").append("\n");
        sb.append("· 发现时间：").append(r.firstSeenAt.atZone(ZoneId.of("Asia/Shanghai")).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))).append("\n\n");
        sb.append("接入方式：前往「模型与供应商 → 模型上新」（或右上角模型上新面板）找到该模型，点击「加入模型库」即可一键接入。");
        return sb.toString();
    }

    private static String formatContext(int ctx) {
        if (ctx >= 1_000_000) return trimZero(ctx / 1_000_000.0) + "M";
        if (ctx >= 1000) return trimZero(ctx / 1000.0) + "K";
        return String.valueOf(ctx);
    }

    private static String trimZero(double v) {
        String s = String.format(Locale.ROOT, "%.1f", v);
        return s.endsWith(".0") ? s.substring(0, s.length() - 2) : s;
    }

    // ---------- 工具方法 ----------

    private boolean saveIgnoreDuplicate(AiModelReleaseEntity r) {
        try {
            releases.save(r);
            return true;
        } catch (DataIntegrityViolationException e) {
            return false;
        }
    }

    private AiModelReleaseEntity buildRelease(String providerCode, RemoteModel rm) {
        AiModelReleaseEntity r = new AiModelReleaseEntity();
        r.providerCode = providerCode;
        r.modelKey = rm.modelKey();
        r.displayName = rm.displayName().length() > 128 ? rm.displayName().substring(0, 128) : rm.displayName();
        r.contextLength = rm.contextLength();
        r.abilitySummary = rm.abilitySummary() == null ? "" : rm.abilitySummary();
        return r;
    }

    private Map<String, String> providerNameMap() {
        Map<String, String> m = new HashMap<>();
        for (AiProviderEntity p : providers.findAll()) m.put(p.code, p.displayName);
        return m;
    }

    private Map<String, Object> vo(AiModelReleaseEntity r, Map<String, String> names) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.id);
        m.put("providerCode", r.providerCode);
        m.put("providerName", names.getOrDefault(r.providerCode, r.providerCode));
        m.put("modelKey", r.modelKey);
        m.put("displayName", r.displayName);
        m.put("contextLength", r.contextLength);
        m.put("abilitySummary", r.abilitySummary);
        m.put("status", r.status);
        m.put("readFlag", r.readFlag);
        m.put("firstSeenAt", r.firstSeenAt);
        m.put("readAt", r.readAt);
        return m;
    }

    private static List<String> splitCodes(String raw) {
        if (!StringUtils.hasText(raw)) return new ArrayList<>();
        List<String> list = new ArrayList<>();
        for (String s : raw.split(",")) {
            String t = s.trim();
            if (!t.isEmpty() && !list.contains(t)) list.add(t);
        }
        return list;
    }

    @SuppressWarnings("unchecked")
    private static String normalizeCodeList(Object v) {
        List<String> list = new ArrayList<>();
        if (v instanceof List<?> l) {
            for (Object o : l) {
                if (o == null) continue;
                String s = String.valueOf(o).trim();
                if (!s.isEmpty() && s.length() <= 32 && !list.contains(s)) list.add(s);
            }
        } else {
            list = splitCodes(String.valueOf(v));
        }
        return String.join(",", list);
    }
}
