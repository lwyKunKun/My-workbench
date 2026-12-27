package com.workbench.api.stock;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.api.admin.AiUsageService;
import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.api.kb.AiChatModelResolver.Resolved;
import com.workbench.api.websocket.NoticePushService;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.GitHubWatchConfigEntity;
import com.workbench.infra.m4.GitHubWatchConfigJpa;
import com.workbench.infra.m4.StockDatasourceEndpointEntity;
import com.workbench.infra.m4.StockDatasourceEndpointJpa;
import com.workbench.infra.m4.StockDatasourceSyncEntity;
import com.workbench.infra.m4.StockDatasourceSyncJpa;
import com.workbench.infra.sys.SysNoticeEntity;
import com.workbench.infra.sys.SysNoticeJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A股数据看板 · 上游数据源(a-stock-data Skill 仓库)更新同步监控。
 *
 * 工作方式对标 GitHub 更新监控：
 * 1. 版本感知：每小时 ETag 条件请求 SKILL.md(sha/frontmatter version) 与最新 release(tag+notes)；
 *    sha 变化 → compare 生成零 token 更新报告（release notes 当摘要 + 补丁提取变更函数 + 台账映射影响 Java 文件）。
 * 2. 健康探活：对看板在用端点做轻量轮询探活，连续失败 ≥2 判异常并推送，恢复后通知消除。
 * 3. AI 移植建议：按模型中心 stock_ds_sync 功能生成方法级 Java 修改建议（Redis 缓存，仅供参考人工确认）。
 * 4. 「知道了」acknowledge 推进基线，表示人工已完成同步。
 */
@Service
public class StockDatasourceSyncService {
    private static final Logger log = LoggerFactory.getLogger(StockDatasourceSyncService.class);
    private static final ObjectMapper OM = new ObjectMapper();
    private static final String REPO = "simonlin1212/a-stock-data";
    private static final String SKILL_CONTENTS_URL = "https://api.github.com/repos/" + REPO + "/contents/SKILL.md";
    private static final String RELEASE_LATEST_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String COMMITS_HEAD_URL = "https://api.github.com/repos/" + REPO + "/commits?per_page=1";
    private static final String COMPARE_URL_FMT = "https://api.github.com/repos/" + REPO + "/compare/%s...%s";
    private static final String SKILL_RAW_URL = "https://github.com/" + REPO + "/blob/main/SKILL.md";
    private static final String LINK_URL = "/admin/stock/data";
    private static final String BIZ_TYPE = "stock-datasource";
    private static final String NOTICE_CREATOR = "数据源同步监控";
    private static final DateTimeFormatter HM_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final long CHECK_INTERVAL_MINUTES = 60;
    /** AI 建议输入里 SKILL.md 补丁的 '+行' 摘录上限 */
    private static final int PATCH_EXCERPT_LINES = 260;
    private static final int AI_MAX_TOKENS = 3000;

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final StockDatasourceSyncJpa syncRepo;
    private final StockDatasourceEndpointJpa endpointRepo;
    private final GitHubWatchConfigJpa watchConfigs;
    private final NoticePushService noticePush;
    private final SysNoticeJpa sysNotices;
    private final AiChatModelResolver chatResolver;
    private final AiUsageService usageService;
    private final org.springframework.data.redis.core.StringRedisTemplate redis;

    private final ReentrantLock checkLock = new ReentrantLock();
    /** SKILL.md contents API 的 ETag（内存即可，重启后首轮全量请求） */
    private volatile String skillEtag = "";
    /** 更新报告内存缓存（key = base12...head12） */
    private volatile Map<String, Object> cachedReport;
    private volatile String cachedReportKey = "";
    /** AI 建议生成互斥（同版本区间重复点击直接回缓存） */
    private final ReentrantLock aiLock = new ReentrantLock();

    // ---------- 健康探活状态（内存，重启后重新探测） ----------
    public static class Health {
        public final String name;
        public final String title;
        public final String javaFile;
        public boolean ok;
        public boolean everRun;
        public long latencyMs;
        public Instant lastRunAt;
        public Instant lastOkAt;
        public Instant lastFailAt;
        public String failReason = "";
        public int failStreak;
        public boolean notifiedUnhealthy;

        Health(String name, String title, String javaFile) {
            this.name = name;
            this.title = title;
            this.javaFile = javaFile;
        }
    }

    private record Probe(String name, String title, String javaFile, Supplier<Object> call) {}

    private final List<Probe> probes;
    private final Map<String, Health> healthMap = new ConcurrentHashMap<>();

    public StockDatasourceSyncService(StockDatasourceSyncJpa syncRepo,
                                      StockDatasourceEndpointJpa endpointRepo,
                                      GitHubWatchConfigJpa watchConfigs,
                                      NoticePushService noticePush,
                                      SysNoticeJpa sysNotices,
                                      AiChatModelResolver chatResolver,
                                      AiUsageService usageService,
                                      org.springframework.data.redis.core.StringRedisTemplate redis,
                                      TencentQuoteClient tencent,
                                      EastmoneyClient eastmoney,
                                      EastmoneyExtClient eastmoneyExt,
                                      ThsClient ths,
                                      CninfoClient cninfo,
                                      ValuationService valuation,
                                      SinaFinanceClient sinaFinance) {
        this.syncRepo = syncRepo;
        this.endpointRepo = endpointRepo;
        this.watchConfigs = watchConfigs;
        this.noticePush = noticePush;
        this.sysNotices = sysNotices;
        this.chatResolver = chatResolver;
        this.usageService = usageService;
        this.redis = redis;
        this.probes = buildProbes(tencent, eastmoney, eastmoneyExt, ths, cninfo, valuation, sinaFinance);
    }

    private static List<Probe> buildProbes(TencentQuoteClient tencent,
                                           EastmoneyClient eastmoney,
                                           EastmoneyExtClient ext,
                                           ThsClient ths,
                                           CninfoClient cninfo,
                                           ValuationService valuation,
                                           SinaFinanceClient sinaFinance) {
        List<Probe> list = new ArrayList<>();
        list.add(new Probe("tencent_quotes", "腾讯实时行情", "TencentQuoteClient.java",
                () -> tencent.quote(List.of("600519"))));
        list.add(new Probe("fund_flow_minute", "东财分时资金流", "EastmoneyClient.java",
                () -> eastmoney.fundFlowMinute("600519")));
        list.add(new Probe("concept_blocks", "个股所属板块", "EastmoneyClient.java",
                () -> eastmoney.conceptBlocks("600519")));
        list.add(new Probe("full_valuation", "全维度估值结论", "ValuationService.java",
                () -> valuation.fullValuation("600519")));
        list.add(new Probe("research_reports", "个股研报", "EastmoneyExtClient.java",
                () -> ext.reports("600519", 1)));
        list.add(new Probe("margin_trading", "融资融券", "EastmoneyExtClient.java",
                () -> ext.marginTrading("000001", 5)));
        list.add(new Probe("lockup_expiry", "解禁时间表", "EastmoneyExtClient.java",
                () -> ext.lockupExpiry("600519",
                        java.time.LocalDate.now().format(java.time.format.DateTimeFormatter.ISO_LOCAL_DATE), 30)));
        list.add(new Probe("em_hot_rank", "东财热榜", "EastmoneyExtClient.java",
                () -> ext.emHotRank(10)));
        list.add(new Probe("ths_eps_forecast", "同花顺 EPS 预测", "ThsClient.java",
                () -> ths.thsEpsForecast("600519")));
        list.add(new Probe("ths_hot_list", "同花顺热榜", "ThsClient.java",
                () -> ths.thsHotList("day")));
        list.add(new Probe("cninfo_announcements", "巨潮公告", "CninfoClient.java",
                () -> cninfo.announcements("600519", 5)));
        list.add(new Probe("sina_financial_summary", "新浪财务摘要", "SinaFinanceClient.java",
                () -> sinaFinance.buildFinancialSummary("600519")));
        return List.copyOf(list);
    }

    // ---------- 状态与总览 ----------

    private StockDatasourceSyncEntity state() {
        return syncRepo.findById(1).orElseGet(() -> {
            StockDatasourceSyncEntity e = new StockDatasourceSyncEntity();
            e.id = 1;
            e.lastStatus = "尚未执行过巡检";
            e.updateTime = Instant.now();
            return syncRepo.save(e);
        });
    }

    private String githubToken() {
        return watchConfigs.findById(1)
                .map(c -> c.githubToken == null ? "" : c.githubToken.trim())
                .orElse("");
    }

    public Map<String, Object> overview() {
        StockDatasourceSyncEntity s = state();
        boolean updateAvailable = StringUtils.hasText(s.baseSha)
                && StringUtils.hasText(s.lastSeenSha)
                && !s.baseSha.equals(s.lastSeenSha);

        Map<String, Object> health = healthSummary();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("repoUrl", "https://github.com/" + REPO);
        out.put("skillUrl", SKILL_RAW_URL);
        out.put("baseSha", shortSha(s.baseSha));
        out.put("baseVersion", nullToEmpty(s.baseVersion));
        out.put("lastSeenSha", shortSha(s.lastSeenSha));
        out.put("lastSeenVersion", nullToEmpty(s.lastSeenVersion));
        out.put("updateAvailable", updateAvailable);
        out.put("lastCheckTime", s.lastCheckTime);
        out.put("lastStatus", nullToEmpty(s.lastStatus));
        out.put("health", health);
        return out;
    }

    private Map<String, Object> healthSummary() {
        List<Map<String, Object>> items = new ArrayList<>();
        int ok = 0;
        int pending = 0;
        List<String> unhealthyNames = new ArrayList<>();
        for (Probe p : probes) {
            Health h = healthMap.get(p.name());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", p.name());
            m.put("title", p.title());
            m.put("javaFile", p.javaFile());
            if (h == null || !h.everRun) {
                m.put("status", "pending");
                pending++;
            } else {
                boolean healthy = h.ok;
                m.put("status", healthy ? "ok" : "fail");
                m.put("latencyMs", h.latencyMs);
                m.put("lastOkAt", h.lastOkAt);
                m.put("lastFailAt", h.lastFailAt);
                m.put("failReason", h.failReason);
                m.put("failStreak", h.failStreak);
                m.put("healthy", healthy && h.failStreak < 2);
                if (healthy && h.failStreak < 2) ok++;
                else unhealthyNames.add(p.title());
            }
            items.add(m);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", probes.size());
        out.put("okCount", ok);
        out.put("pendingCount", pending);
        out.put("unhealthyNames", unhealthyNames);
        out.put("endpoints", items);
        return out;
    }

    // ---------- 巡检调度 ----------

    @Scheduled(fixedDelay = 60_000, initialDelay = 180_000)
    public void scheduledTick() {
        StockDatasourceSyncEntity s = state();
        Instant last = s.lastCheckTime;
        if (last != null && Duration.between(last, Instant.now()).toMinutes() < CHECK_INTERVAL_MINUTES) return;
        runCheck(false);
    }

    /** 手动/强制检查（「立即检查」按钮） */
    public Map<String, Object> runCheck(boolean force) {
        if (!checkLock.tryLock()) {
            return Map.of("summary", "已有检查任务正在执行", "skipped", true);
        }
        try {
            checkVersion(force);
            return overview();
        } finally {
            checkLock.unlock();
        }
    }

    // ---------- 版本感知与报告 ----------

    private void checkVersion(boolean force) {
        StockDatasourceSyncEntity s = state();
        try {
            ApiResp skill = fetchGithub(SKILL_CONTENTS_URL, skillEtag);
            if (skill.status() == 304) {
                s.lastCheckTime = Instant.now();
                s.lastStatus = "上游无变化（ETag 304），版本 " + nullToEmpty(s.lastSeenVersion);
                s.updateTime = Instant.now();
                syncRepo.save(s);
                return;
            }
            if (skill.status() != 200 || skill.body() == null || !skill.body().has("sha")) {
                throw new ServiceException("SKILL.md 内容接口返回异常(HTTP " + skill.status() + ")");
            }
            skillEtag = skill.etag();
            String version = parseSkillVersion(skill.body());

            // 注意：contents API 的 sha 是 SKILL.md 的文件 blob sha，不能用于 compare；
            // 必须取分支 HEAD 的 commit sha（与上游桌面端 datasource_watch 一致）
            ApiResp head = fetchGithub(COMMITS_HEAD_URL, null);
            if (head.status() != 200 || head.body() == null || !head.body().isArray() || head.body().isEmpty()) {
                throw new ServiceException("无法获取上游分支 HEAD commit（HTTP " + head.status() + "）");
            }
            String headSha = head.body().get(0).path("sha").asText("");

            // 最新 release：tag + body（作为报告摘要与版本参照）
            String releaseTag = "";
            String releaseBody = "";
            try {
                ApiResp rel = fetchGithub(RELEASE_LATEST_URL, null);
                if (rel.status() == 200 && rel.body() != null) {
                    releaseTag = rel.body().path("tag_name").asText("");
                    releaseBody = rel.body().path("body").asText("");
                }
            } catch (Exception e) {
                log.warn("数据源同步读取最新 release 失败：{}", e.getClass().getSimpleName());
            }

            boolean firstBaseline = !StringUtils.hasText(s.baseSha);
            String prevLastSeenSha = s.lastSeenSha;
            String prevLastSeenVersion = s.lastSeenVersion;

            s.lastSeenSha = headSha;
            s.lastSeenVersion = version;
            s.lastCheckTime = Instant.now();

            if (firstBaseline) {
                // 首次运行：静默建立基线（当前上游 = 已移植状态）
                s.baseSha = headSha;
                s.baseVersion = version;
                s.lastStatus = "已建立基线：上游 " + version + "（" + shortSha(headSha) + "），后续更新将在此基线上对比";
                s.updateTime = Instant.now();
                syncRepo.save(s);
                log.info("数据源同步基线建立 version={} sha={}", version, shortSha(headSha));
                return;
            }

            boolean moved = !headSha.equals(s.baseSha);
            if (!moved) {
                s.lastStatus = "上游与基线一致（" + version + "），无待同步更新";
                s.updateTime = Instant.now();
                syncRepo.save(s);
                cachedReport = null;
                return;
            }

            s.lastStatus = "上游有更新：" + nullToEmpty(s.baseVersion) + " → " + version
                    + "（" + shortSha(s.baseSha) + " → " + shortSha(headSha) + "）";
            s.updateTime = Instant.now();
            syncRepo.save(s);
            cachedReport = null;

            // 版本变化（而非同一版本内的 commit 移动）才推送通知，同一版本只推一次
            boolean versionChanged = StringUtils.hasText(version)
                    && !version.equals(prevLastSeenVersion == null ? "" : prevLastSeenVersion);
            if (versionChanged && forcePushAllowed(prevLastSeenSha)) {
                pushUpdateNotice(s, version, releaseBody);
            }
        } catch (Exception e) {
            log.warn("数据源同步巡检失败：{}", e.getMessage());
            s.lastCheckTime = Instant.now();
            s.lastStatus = trunc("巡检失败：" + e.getMessage(), 480);
            s.updateTime = Instant.now();
            syncRepo.save(s);
            if (e instanceof ServiceException && String.valueOf(e.getMessage()).contains("配额")) {
                // 与 GitHub 监控同样的限流提示，等待下一轮
            }
        }
    }

    private boolean forcePushAllowed(String prevLastSeenSha) {
        // 首轮巡检 prev 为空时不推（基线建立当轮）
        return StringUtils.hasText(prevLastSeenSha);
    }

    private void pushUpdateNotice(StockDatasourceSyncEntity s, String newVersion, String releaseBody) {
        String title = "上游数据源更新：" + nullToEmpty(s.baseVersion) + " → " + newVersion;
        StringBuilder text = new StringBuilder();
        text.append("a-stock-data 上游数据源发布新版本 ").append(newVersion)
                .append("，A股数据看板的 Java 数据源可能需要同步移植。\n\n");
        String summary = StringUtils.hasText(releaseBody) ? releaseBody : "";
        if (summary.length() > 800) summary = summary.substring(0, 800) + "…";
        if (!summary.isBlank()) text.append("变更说明：\n").append(summary).append("\n\n");
        text.append("可在「A股数据看板」顶部提示条打开数据源同步报告，查看受影响的 Java 文件与移植建议。");
        String head12 = shortSha(s.lastSeenSha);
        try {
            SysNoticeEntity n = new SysNoticeEntity();
            n.noticeTitle = title.length() > 100 ? title.substring(0, 100) : title;
            n.noticeType = "1";
            n.noticeContent = text.toString();
            n.status = "0";
            n.createBy = NOTICE_CREATOR;
            n.createTime = Instant.now();
            n.remark = ("stock-ds-sync:" + head12).substring(0, Math.min(500, ("stock-ds-sync:" + head12).length()));
            sysNotices.save(n);
        } catch (Exception e) {
            log.warn("数据源同步写入通知公告表失败：{}", e.getMessage());
        }
        noticePush.broadcastNoticeWithLink(title, "1",
                "上游 a-stock-data 发布 " + newVersion + "，点击查看受影响的 Java 数据源文件与移植建议",
                "stock-ds-sync-" + head12, LINK_URL, BIZ_TYPE);
    }

    /** 解析 SKILL.md frontmatter 的 version: 字段 */
    private String parseSkillVersion(JsonNode contentsBody) {
        try {
            String content = contentsBody.path("content").asText("");
            if (!StringUtils.hasText(content)) return "";
            String decoded = new String(Base64.getMimeDecoder().decode(content), StandardCharsets.UTF_8);
            Matcher m = Pattern.compile("(?m)^version:\\s*([0-9][0-9.]*)").matcher(decoded);
            return m.find() ? m.group(1) : "";
        } catch (Exception e) {
            return "";
        }
    }

    public Map<String, Object> report() {
        StockDatasourceSyncEntity s = state();
        boolean updateAvailable = StringUtils.hasText(s.baseSha)
                && StringUtils.hasText(s.lastSeenSha)
                && !s.baseSha.equals(s.lastSeenSha);
        Map<String, Object> out = new LinkedHashMap<>();
        if (!updateAvailable) {
            out.put("updateAvailable", false);
            out.put("baseVersion", nullToEmpty(s.baseVersion));
            out.put("lastSeenVersion", nullToEmpty(s.lastSeenVersion));
            out.put("message", "上游与已同步基线一致，无需移植");
            return out;
        }
        String key = shortSha(s.baseSha) + "..." + shortSha(s.lastSeenSha);
        if (cachedReport != null && key.equals(cachedReportKey)) {
            return cachedReport;
        }
        Map<String, Object> report = buildReport(s.baseSha, s.lastSeenSha,
                nullToEmpty(s.baseVersion), nullToEmpty(s.lastSeenVersion));
        cachedReport = report;
        cachedReportKey = key;
        return report;
    }

    private Map<String, Object> buildReport(String baseSha, String headSha, String baseVersion, String headVersion) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("updateAvailable", true);
        out.put("baseVersion", baseVersion);
        out.put("headVersion", headVersion);
        out.put("baseSha", shortSha(baseSha));
        out.put("headSha", shortSha(headSha));

        List<Map<String, Object>> commits = new ArrayList<>();
        LinkedHashSet<String> sections = new LinkedHashSet<>();
        LinkedHashSet<String> funcs = new LinkedHashSet<>();
        StringBuilder fallbackSummary = new StringBuilder();
        try {
            // 注意：GitHub compare 对本仓库用全量 sha 偶发 404，统一用 12 位短 sha（实测稳定）
            ApiResp cmp = fetchGithub(String.format(COMPARE_URL_FMT, shortSha(baseSha), shortSha(headSha)), null);
            if (cmp.status() == 200 && cmp.body() != null) {
                for (JsonNode c : cmp.body().path("commits")) {
                    String msg = c.path("commit").path("message").asText("");
                    String firstLine = msg.split("\r?\n")[0];
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("sha", shortSha(c.path("sha").asText("")));
                    m.put("message", firstLine);
                    m.put("date", c.path("commit").path("committer").path("date").asText(""));
                    commits.add(m);
                    if (fallbackSummary.length() < 1500) {
                        fallbackSummary.append("· ").append(firstLine).append('\n');
                    }
                    collectFuncRefs(msg, sections, funcs);
                }
                for (JsonNode f : cmp.body().path("files")) {
                    if (!"SKILL.md".equals(f.path("filename").asText(""))) continue;
                    String patch = f.path("patch").asText("");
                    collectFuncRefs(extractAddedLines(patch), sections, funcs);
                    break;
                }
            }
        } catch (Exception e) {
            log.warn("数据源同步生成报告 compare 失败：{}", e.getMessage());
            out.put("compareError", "获取上游差异失败：" + e.getMessage());
        }

        // 摘要：优先 release notes
        String summary = "";
        try {
            ApiResp rel = fetchGithub(RELEASE_LATEST_URL, null);
            if (rel.status() == 200 && rel.body() != null) {
                String tag = rel.body().path("tag_name").asText("");
                String body = rel.body().path("body").asText("");
                if (StringUtils.hasText(body) && tag.replace("v", "").startsWith(headVersion)) {
                    summary = body;
                }
            }
        } catch (Exception ignored) {}
        if (!StringUtils.hasText(summary)) summary = fallbackSummary.toString();
        if (summary.length() > 3000) summary = summary.substring(0, 3000) + "…";
        out.put("summary", summary);

        // 函数/章节提取：release notes 是最完整来源（每条变更都带 §x.y `func()` 引用）；
        // SKILL.md 大版本重写时 compare 会省略 patch，notes 可以兜底
        collectFuncRefs(summary, sections, funcs);
        out.put("commits", commits);
        out.put("changedSections", new ArrayList<>(sections));

        // 台账映射：受影响（在用）/ 无需跟随（故意不移植）/ 新增待评估
        List<Map<String, Object>> impacted = new ArrayList<>();
        List<Map<String, Object>> unported = new ArrayList<>();
        List<String> unknown = new ArrayList<>();
        for (String func : funcs) {
            StockDatasourceEndpointEntity row = endpointRepo.findByFuncName(func);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("func", func);
            if (row == null) {
                unknown.add(func);
                continue;
            }
            m.put("title", row.title);
            m.put("skillSection", row.skillSection);
            m.put("javaFile", row.javaFile);
            m.put("javaMethod", row.javaMethod);
            if ("1".equals(row.followed)) impacted.add(m);
            else unported.add(m);
        }
        out.put("impacted", impacted);
        out.put("unported", unported);
        out.put("unknownFunctions", unknown);
        out.put("generatedAt", Instant.now().toString());
        return out;
    }

    private static final Pattern SECTION_RE = Pattern.compile("§(\\d+\\.\\d+)");
    private static final Pattern FUNC_RE = Pattern.compile("`([a-z][a-z0-9_]{2,40})\\(\\)`");

    /** 从文本中收集 §章节 与 `func()` 引用 */
    private void collectFuncRefs(String text, Set<String> sections, Set<String> funcs) {
        if (!StringUtils.hasText(text)) return;
        Matcher s = SECTION_RE.matcher(text);
        while (s.find()) sections.add("§" + s.group(1));
        Matcher f = FUNC_RE.matcher(text);
        while (f.find()) funcs.add(f.group(1));
    }

    /** 取补丁中新增行（'+' 开头），限量 */
    private String extractAddedLines(String patch) {
        if (!StringUtils.hasText(patch)) return "";
        StringBuilder sb = new StringBuilder();
        int count = 0;
        for (String line : patch.split("\n")) {
            if (line.startsWith("+") && !line.startsWith("+++")) {
                sb.append(line.substring(1)).append('\n');
                if (++count >= PATCH_EXCERPT_LINES) break;
            }
        }
        return sb.toString();
    }

    /** 「知道了」：人工完成移植后推进基线 */
    public Map<String, Object> acknowledge() {
        StockDatasourceSyncEntity s = state();
        if (!StringUtils.hasText(s.lastSeenSha)) throw new ServiceException("尚未巡检到上游版本，无法确认");
        s.baseSha = s.lastSeenSha;
        s.baseVersion = s.lastSeenVersion;
        s.lastStatus = "已确认同步至上游 " + nullToEmpty(s.lastSeenVersion) + "（" + shortSha(s.lastSeenSha) + "）";
        s.updateTime = Instant.now();
        syncRepo.save(s);
        cachedReport = null;
        return overview();
    }

    // ---------- AI 移植建议 ----------

    public Map<String, Object> aiAdvice(boolean regenerate, Long userId) {
        StockDatasourceSyncEntity s = state();
        boolean updateAvailable = StringUtils.hasText(s.baseSha)
                && StringUtils.hasText(s.lastSeenSha)
                && !s.baseSha.equals(s.lastSeenSha);
        if (!updateAvailable) throw new ServiceException("当前无待同步更新，无需生成建议");
        String cacheKey = ("stock:ds:sync:advice:" + shortSha(s.baseSha) + "..." + shortSha(s.lastSeenSha))
                .toLowerCase(Locale.ROOT);

        if (!regenerate) {
            try {
                String cached = redis.opsForValue().get(cacheKey);
                if (StringUtils.hasText(cached)) {
                    return OM.readValue(cached, Map.class);
                }
            } catch (Exception e) {
                log.warn("读取 AI 建议缓存失败：{}", e.getClass().getSimpleName());
            }
        }

        aiLock.lock();
        try {
            if (!regenerate) {
                try {
                    String cached = redis.opsForValue().get(cacheKey);
                    if (StringUtils.hasText(cached)) {
                        return OM.readValue(cached, Map.class);
                    }
                } catch (Exception ignored) {}
            }
            Map<String, Object> advice = generateAdvice(s, userId);
            try {
                redis.opsForValue().set(cacheKey, OM.writeValueAsString(advice), Duration.ofDays(7));
            } catch (Exception e) {
                log.warn("写入 AI 建议缓存失败：{}", e.getClass().getSimpleName());
            }
            return advice;
        } finally {
            aiLock.unlock();
        }
    }

    private Map<String, Object> generateAdvice(StockDatasourceSyncEntity s, Long userId) {
        Map<String, Object> report = report();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> impacted = (List<Map<String, Object>>) report.getOrDefault("impacted", List.of());
        if (impacted.isEmpty()) {
            throw new ServiceException("本次更新没有影响看板在用端点，无需生成建议");
        }

        // 上游补丁摘录：重新拉 compare 取 '+ 行'（短 sha，规避 compare 全量 sha 404 问题）
        String patchExcerpt = "";
        try {
            ApiResp cmp = fetchGithub(String.format(COMPARE_URL_FMT, shortSha(s.baseSha), shortSha(s.lastSeenSha)), null);
            if (cmp.status() == 200 && cmp.body() != null) {
                for (JsonNode f : cmp.body().path("files")) {
                    if ("SKILL.md".equals(f.path("filename").asText(""))) {
                        patchExcerpt = extractAddedLines(f.path("patch").asText(""));
                        break;
                    }
                }
            }
        } catch (Exception e) {
            log.warn("AI 建议读取上游补丁失败：{}", e.getMessage());
        }
        if (!StringUtils.hasText(patchExcerpt)) {
            // 大版本重写时 compare 会省略 SKILL.md 的 patch，退化为用 release notes 作变更上下文
            Object summary = report.get("summary");
            patchExcerpt = StringUtils.hasText(String.valueOf(summary))
                    ? String.valueOf(summary) : "";
        }
        if (!StringUtils.hasText(patchExcerpt)) {
            throw new ServiceException("未能获取上游变更内容，无法生成建议");
        }

        StringBuilder ledgerText = new StringBuilder();
        for (Map<String, Object> f : impacted) {
            ledgerText.append("- ").append(f.get("func")).append("（").append(f.get("title"))
                    .append("）→ ").append(f.get("javaFile")).append("#").append(f.get("javaMethod")).append('\n');
        }

        String system = """
                你是资深 Java 后端工程师，负责把上游 A 股数据源项目 a-stock-data（SKILL.md，内嵌 Python 代码）\
                的变更移植到 workbench 的 Java 数据源客户端（Spring Boot，使用 SimpleHttp/OkHttp 风格的 HTTP 调用与 Jackson 解析）。\
                请根据上游变更摘录与端点台账，为每个受影响函数给出 Java 方法级修改建议。\
                严格输出 JSON 数组（不要输出任何其他文字）：\
                [{"func":"上游函数名","javaFile":"Xxx.java","suggestion":"中文修改思路，简洁","codeDiff":"建议的 Java 修改代码（完整方法或关键片段）"}]。\
                只对台账列出的函数输出；上游新增参数/字段时说明 Java 端如何对齐；确实无法判断的，suggestion 写明需要人工核对的原因。\
                建议仅供人工参考确认，不会自动应用。""";

        String user = "上游版本：" + nullToEmpty(s.baseVersion) + " → " + nullToEmpty(s.lastSeenVersion)
                + "\n\n受影响端点台账：\n" + ledgerText
                + "\n上游 SKILL.md 变更摘录（新增行）：\n```\n" + patchExcerpt + "\n```";

        Resolved resolved = chatResolver.resolve(AiFeature.STOCK_DS_SYNC, null);

        long start = System.currentTimeMillis();
        long pt = 0, ct = 0, tt = 0;
        String content = null;
        RuntimeException lastError = null;
        for (int attempt = 0; attempt < 2 && content == null; attempt++) {
            try {
                var resp = resolved.client().prompt()
                        .system(system)
                        .user(user)
                        .options(resolved.optionsBuilder().maxTokens(AI_MAX_TOKENS))
                        .call()
                        .chatResponse();
                if (resp != null && resp.getMetadata() != null && resp.getMetadata().getUsage() != null) {
                    var u = resp.getMetadata().getUsage();
                    pt = u.getPromptTokens() != null ? u.getPromptTokens() : 0L;
                    ct = u.getCompletionTokens() != null ? u.getCompletionTokens() : 0L;
                    tt = u.getTotalTokens() != null ? u.getTotalTokens() : (pt + ct);
                }
                content = resp != null && resp.getResult() != null && resp.getResult().getOutput() != null
                        ? resp.getResult().getOutput().getText() : null;
            } catch (RuntimeException e) {
                lastError = e;
            }
        }
        long costMs = System.currentTimeMillis() - start;
        try {
            usageService.record(new AiUsageService.RecordCmd(
                    AiFeature.STOCK_DS_SYNC.code, resolved.modelId(), resolved.modelName(), "", userId,
                    pt, ct, tt, 1, costMs));
        } catch (Exception e) {
            log.warn("数据源同步 AI 用量记账失败：{}", e.getMessage());
        }
        if (!StringUtils.hasText(content)) {
            throw new ServiceException("AI 建议生成失败：" + (lastError != null ? lastError.getMessage() : "模型返回为空"));
        }

        List<Map<String, Object>> suggestions = parseSuggestions(content);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("updateAvailable", true);
        out.put("model", resolved.modelName());
        out.put("generatedAt", Instant.now().toString());
        out.put("usage", Map.of("prompt_tokens", pt, "completion_tokens", ct, "total_tokens", tt));
        out.put("suggestions", suggestions);
        out.put("notice", "建议由 AI 生成，仅供人工参考确认；不自动应用到代码。");
        return out;
    }

    /** 从模型输出中宽松解析 JSON 数组（容忍 markdown 代码块包裹） */
    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseSuggestions(String content) {
        String text = content.trim();
        int start = text.indexOf('[');
        int end = text.lastIndexOf(']');
        if (start < 0 || end <= start) throw new ServiceException("AI 输出中未找到 JSON 数组，请重试");
        String json = text.substring(start, end + 1);
        try {
            return OM.readValue(json, List.class);
        } catch (Exception e) {
            throw new ServiceException("AI 输出 JSON 解析失败，请重试");
        }
    }

    // ---------- 健康探活 ----------

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 300_000)
    public void scheduledHealthProbe() {
        probeAll();
    }

    public Map<String, Object> probeAll() {
        List<Health> becameUnhealthy = new ArrayList<>();
        for (Probe p : probes) {
            Health h = healthMap.computeIfAbsent(p.name(),
                    k -> new Health(p.name(), p.title(), p.javaFile()));
            boolean prevUnhealthy = h.everRun && h.failStreak >= 2;
            long start = System.currentTimeMillis();
            boolean okNow;
            String reason = "";
            try {
                Object r = p.call().get();
                okNow = probeResultOk(r);
                if (!okNow) reason = "返回数据异常或为空";
            } catch (Exception e) {
                okNow = false;
                reason = shortReason(e);
            }
            h.everRun = true;
            h.ok = okNow;
            h.latencyMs = System.currentTimeMillis() - start;
            h.lastRunAt = Instant.now();
            if (okNow) {
                h.lastOkAt = h.lastRunAt;
                h.failStreak = 0;
                h.failReason = "";
            } else {
                h.lastFailAt = h.lastRunAt;
                h.failStreak++;
                h.failReason = reason;
            }
            if (!prevUnhealthy && h.everRun && h.failStreak >= 2) {
                h.notifiedUnhealthy = true;
                becameUnhealthy.add(h);
            }
            if (prevUnhealthy && okNow && h.failStreak == 0 && h.notifiedUnhealthy) {
                h.notifiedUnhealthy = false;
                pushHealthNotice(p.title() + " 探活恢复", "端点「" + p.title() + "」（" + p.javaFile
                        + "）探活已恢复正常，数据源健康状态解除告警。", "stock-ds-health-recover:" + p.name());
            }
        }
        for (Health h : becameUnhealthy) {
            pushHealthNotice("数据源端点探活异常", "端点「" + h.title + "」（" + h.javaFile
                    + "）连续 " + h.failStreak + " 次探活失败：" + h.failReason
                    + "。可能数据源网站改版，请关注 A股数据看板数据是否正常。", "stock-ds-health:" + h.name);
        }
        return healthSummary();
    }

    /** 探活结果判定：Map 含 error 视为失败；List 允许为空（部分数据天然可能为空） */
    private boolean probeResultOk(Object r) {
        if (r == null) return false;
        if (r instanceof Map<?, ?> m) return !m.containsKey("error");
        if (r instanceof List<?> l) return !l.isEmpty();
        return true;
    }

    private void pushHealthNotice(String title, String content, String remark) {
        try {
            SysNoticeEntity n = new SysNoticeEntity();
            n.noticeTitle = trunc(title, 100);
            n.noticeType = "1";
            n.noticeContent = content;
            n.status = "0";
            n.createBy = NOTICE_CREATOR;
            n.createTime = Instant.now();
            n.remark = trunc(remark, 500);
            sysNotices.save(n);
        } catch (Exception e) {
            log.warn("数据源健康通知落库失败：{}", e.getMessage());
        }
        noticePush.broadcastNoticeWithLink(trunc(title, 100), "1", content,
                remark, LINK_URL, BIZ_TYPE);
    }

    // ---------- GitHub HTTP（ETag 条件请求，与 GitHubWatchService 同模式） ----------

    private record ApiResp(int status, String etag, JsonNode body) {}

    private ApiResp fetchGithub(String url, String etag) throws Exception {
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("Accept", "application/vnd.github+json")
                .header("X-GitHub-Api-Version", "2022-11-28")
                .header("User-Agent", "workbench-admin")
                .GET();
        String token = githubToken();
        if (StringUtils.hasText(token)) rb.header("Authorization", "Bearer " + token);
        if (StringUtils.hasText(etag)) rb.header("If-None-Match", etag);

        HttpResponse<String> resp = HTTP.send(rb.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        int code = resp.statusCode();
        String newEtag = resp.headers().firstValue("ETag").orElse("");
        if (code == 304) return new ApiResp(304, etag, null);
        if (code == 200) return new ApiResp(200, newEtag, OM.readTree(resp.body()));
        if (code == 401) throw new ServiceException("GitHub Token 无效或已过期(401)");
        if (code == 403 || code == 429) {
            String remaining = resp.headers().firstValue("x-ratelimit-remaining").orElse("");
            if ("0".equals(remaining)) throw new ServiceException("GitHub 接口配额已用尽，等待下一轮重试");
            throw new ServiceException("GitHub 访问受限(HTTP " + code + ")");
        }
        if (code == 404) throw new ServiceException("上游仓库接口不存在(404)");
        throw new ServiceException("GitHub 接口返回异常(HTTP " + code + ")");
    }

    // ---------- 工具 ----------

    private static String shortSha(String sha) {
        return sha == null || sha.length() <= 12 ? (sha == null ? "" : sha) : sha.substring(0, 12);
    }

    private static String nullToEmpty(String v) {
        return v == null ? "" : v;
    }

    private static String trunc(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }

    private String shortReason(Throwable e) {
        String name = e.getClass().getSimpleName();
        if (name.contains("Timeout")) return "请求超时";
        if (name.contains("Connect")) return "连接失败";
        return name;
    }

    /** 给前端展示用的时间格式化（HH:mm） */
    public static String formatHm(Instant instant) {
        if (instant == null) return "";
        return HM_FMT.format(instant.atZone(ZoneId.systemDefault()));
    }
}
