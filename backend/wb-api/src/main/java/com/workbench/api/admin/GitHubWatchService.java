package com.workbench.api.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.api.websocket.ExternalWebhookNotifier;
import com.workbench.api.websocket.NoticePushService;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.GitHubRepoEntity;
import com.workbench.infra.m4.GitHubRepoJpa;
import com.workbench.infra.m4.GitHubWatchConfigEntity;
import com.workbench.infra.m4.GitHubWatchConfigJpa;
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
import java.util.concurrent.locks.ReentrantLock;

/**
 * GitHub 项目作者更新监控：
 * 定时轮询已收藏仓库的 commits 与 releases 接口（ETag 条件请求，304 不占主 API 配额），
 * 首次静默建立基线游标，之后新 Release 与新 Commit（同周期合并摘要，避免连推刷屏）触发：
 * 站内铃铛 WebSocket 推送 + 通知公告 sys_notice 落库 + 可选外部 Webhook（合并发送）。
 */
@Service
public class GitHubWatchService {
    private static final Logger log = LoggerFactory.getLogger(GitHubWatchService.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String LINK_URL = "/admin/github/repo";
    private static final String BIZ_TYPE = "github-watch";
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DateTimeFormatter HM_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final GitHubRepoJpa repos;
    private final GitHubWatchConfigJpa configs;
    private final NoticePushService noticePush;
    private final SysNoticeJpa sysNotices;
    private final ExternalWebhookNotifier webhookNotifier;

    private final ReentrantLock runLock = new ReentrantLock();
    /** 匿名配额限流窗口重置时间（内存记录，重启后首次请求若仍 403 会重新捕获） */
    private volatile Instant rateLimitResetAt = null;
    /** 上一轮是否因配额限流中止：限流窗口结束后立即补跑，不必再等一个完整间隔 */
    private volatile boolean lastRunRateLimited = false;

    public GitHubWatchService(GitHubRepoJpa repos, GitHubWatchConfigJpa configs,
                              NoticePushService noticePush, SysNoticeJpa sysNotices,
                              ExternalWebhookNotifier webhookNotifier) {
        this.repos = repos;
        this.configs = configs;
        this.noticePush = noticePush;
        this.sysNotices = sysNotices;
        this.webhookNotifier = webhookNotifier;
    }

    // ---------- 配置与总览 ----------

    public GitHubWatchConfigEntity getOrCreateConfig() {
        return configs.findById(1).orElseGet(() -> {
            GitHubWatchConfigEntity c = new GitHubWatchConfigEntity();
            c.id = 1;
            c.enabled = "1";
            c.intervalMinutes = 10;
            c.lastStatus = "尚未执行过巡检";
            c.updateTime = Instant.now();
            return configs.save(c);
        });
    }

    private Map<String, Object> configVo(GitHubWatchConfigEntity c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", "1".equals(trim(c.enabled)));
        m.put("intervalMinutes", c.intervalMinutes == null ? 10 : c.intervalMinutes);
        m.put("githubTokenSet", StringUtils.hasText(c.githubToken));
        m.put("webhookUrl", c.webhookUrl == null ? "" : c.webhookUrl);
        m.put("webhookSecretSet", StringUtils.hasText(c.webhookSecret));
        m.put("lastCheckTime", c.lastCheckTime);
        m.put("lastStatus", c.lastStatus == null ? "" : c.lastStatus);
        m.put("rateLimitResetAt", currentRateLimitReset());
        return m;
    }

    /** 返回尚未过期的限流窗口重置时间；已过期则顺手清理标记 */
    private Instant currentRateLimitReset() {
        Instant rl = rateLimitResetAt;
        if (rl == null) return null;
        if (rl.isAfter(Instant.now())) return rl;
        rateLimitResetAt = null;
        return null;
    }

    private static String formatHm(Instant instant) {
        return HM_FMT.format(instant.atZone(ZoneId.systemDefault()));
    }

    public Map<String, Object> overview() {
        GitHubWatchConfigEntity c = getOrCreateConfig();
        List<GitHubRepoEntity> all = repos.findAll();
        long watched = all.stream().filter(g -> "1".equals(trim(g.watchEnabled))).count();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("config", configVo(c));
        out.put("watchedCount", watched);
        out.put("totalCount", all.size());
        return out;
    }

    public Map<String, Object> updateConfig(Map<String, Object> body) {
        GitHubWatchConfigEntity c = getOrCreateConfig();
        if (body.get("enabled") != null) {
            Object v = body.get("enabled");
            c.enabled = (v instanceof Boolean b ? b : "1".equals(String.valueOf(v))) ? "1" : "0";
        }
        if (body.get("intervalMinutes") != null && StringUtils.hasText(String.valueOf(body.get("intervalMinutes")))) {
            int minutes;
            try {
                minutes = Integer.parseInt(String.valueOf(body.get("intervalMinutes")));
            } catch (NumberFormatException e) {
                throw new ServiceException("巡检间隔需为整数分钟");
            }
            if (minutes < 1 || minutes > 1440) throw new ServiceException("巡检间隔需在 1~1440 分钟之间");
            c.intervalMinutes = minutes;
        }
        if (body.get("webhookUrl") != null) {
            String url = String.valueOf(body.get("webhookUrl")).trim();
            if (url.length() > 512) throw new ServiceException("Webhook 地址过长");
            if (!url.isEmpty() && !url.startsWith("http://") && !url.startsWith("https://")) {
                throw new ServiceException("Webhook 地址需以 http:// 或 https:// 开头");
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
        if (Boolean.TRUE.equals(body.get("clearGithubToken"))) {
            c.githubToken = "";
        } else if (body.get("githubToken") != null && StringUtils.hasText(String.valueOf(body.get("githubToken")))) {
            String token = String.valueOf(body.get("githubToken")).trim();
            if (token.length() > 255) throw new ServiceException("GitHub Token 过长");
            c.githubToken = token;
            // 配置了新的独立 Token 后不再受匿名 IP 配额窗口限制，立即解除避让
            rateLimitResetAt = null;
            lastRunRateLimited = false;
        }
        c.updateTime = Instant.now();
        return configVo(configs.save(c));
    }

    /** 更新单个仓库的监控开关与关注类型 */
    public GitHubRepoEntity updateRepoWatch(Long id, Map<String, Object> body) {
        GitHubRepoEntity g = repos.findById(id).orElseThrow(() -> new ServiceException("项目不存在"));
        if (body.get("watchEnabled") != null) {
            Object v = body.get("watchEnabled");
            g.watchEnabled = (v instanceof Boolean b ? b : "1".equals(String.valueOf(v))) ? "1" : "0";
        }
        if (body.get("watchEvents") != null) {
            String normalized = normalizeEvents(String.valueOf(body.get("watchEvents")));
            if (normalized.isEmpty()) throw new ServiceException("请至少选择一种关注类型（发版或提交），或关闭监控开关");
            g.watchEvents = normalized;
        }
        g.updateTime = Instant.now();
        return repos.save(g);
    }

    // ---------- 巡检调度与执行 ----------

    @Scheduled(fixedDelay = 60_000, initialDelay = 150_000)
    public void scheduledTick() {
        GitHubWatchConfigEntity c = getOrCreateConfig();
        if (!"1".equals(trim(c.enabled))) return;
        // 限流窗口内自动跳过，不再向 GitHub 发送无效请求
        if (currentRateLimitReset() != null) return;
        int minutes = c.intervalMinutes == null || c.intervalMinutes < 1 ? 10 : c.intervalMinutes;
        boolean intervalDue = c.lastCheckTime == null
                || Duration.between(c.lastCheckTime, Instant.now()).toMinutes() >= minutes;
        // 上一轮因限流中止的，窗口一结束立即补跑；否则按设定间隔执行
        if (!intervalDue && !lastRunRateLimited) return;
        runCheckInternal();
    }

    public Map<String, Object> runCheck() {
        // 手动「立即检查」在已知限流窗口内直接给出恢复时间，避免白白消耗/刷新限流
        Instant rl = currentRateLimitReset();
        if (rl != null) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("summary", "GitHub 接口配额限流保护中，预计 " + formatHm(rl)
                    + " 自动恢复巡检；如需立即恢复可配置 GitHub Token（5000 次/小时独立额度）");
            out.put("skipped", true);
            out.put("rateLimited", true);
            out.put("checked", 0);
            out.put("okCount", 0);
            out.put("failCount", 0);
            return out;
        }
        Map<String, Object> out = runCheckInternal();
        if (out == null) {
            out = new LinkedHashMap<>();
            out.put("summary", "已有巡检任务正在执行，请稍后查看结果");
            out.put("skipped", true);
        }
        return out;
    }

    private Map<String, Object> runCheckInternal() {
        if (!runLock.tryLock()) return null;
        try {
            return doCheck();
        } finally {
            runLock.unlock();
        }
    }

    private Map<String, Object> doCheck() {
        GitHubWatchConfigEntity cfg = getOrCreateConfig();
        List<GitHubRepoEntity> targets = repos.findAll().stream()
                .filter(g -> "1".equals(trim(g.watchEnabled)))
                .sorted(Comparator.comparing(g -> g.id == null ? 0L : g.id))
                .toList();

        int okCount = 0;
        int failCount = 0;
        int baselineCount = 0;
        int notModifiedCount = 0;
        List<String> failures = new ArrayList<>();
        List<String[]> externalItems = new ArrayList<>();
        int releasePushCount = 0;
        int commitPushCount = 0;
        boolean roundRateLimited = false;
        Instant roundResetAt = null;

        for (GitHubRepoEntity g : targets) {
            String label = (StringUtils.hasText(g.owner) && StringUtils.hasText(g.repoName))
                    ? g.owner + "/" + g.repoName : g.repoUrl;
            try {
                String[] ownerRepo = resolveOwnerRepo(g);
                String owner = ownerRepo[0];
                String repo = ownerRepo[1];
                String token = trim(cfg.githubToken);
                boolean baseline = !"1".equals(trim(g.baselineDone));
                String oldCommitSha = n(g.lastCommitSha);
                String oldReleaseTag = n(g.lastReleaseTag);
                Set<String> events = parseEvents(g.watchEvents);

                boolean repoDirty = false;
                boolean anyError = false;
                boolean allNotModified = true;
                boolean hitRateLimit = false;
                List<String> errs = new ArrayList<>();

                // 1. 拉默认分支最新 commits（维护游标；304 直接跳过）
                List<CommitInfo> newCommits = new ArrayList<>();
                boolean commitsOverflow = false;
                try {
                    ApiResp r = fetchGithub(
                            "https://api.github.com/repos/" + owner + "/" + repo + "/commits?per_page=10",
                            token, baseline ? "" : n(g.etagCommits));
                    if (r.status() == 304) {
                        // 无变化，游标保持不变
                    } else {
                        allNotModified = false;
                        if (!r.body().isArray() || r.body().isEmpty()) {
                            throw new ServiceException("commits 返回为空或格式异常");
                        }
                        List<CommitInfo> all = parseCommits(r.body());
                        CommitInfo latest = all.get(0);
                        g.lastCommitSha = latest.sha;
                        g.lastCommitMessage = latest.message;
                        g.lastCommitAt = latest.date;
                        g.lastCommitUrl = latest.url;
                        g.etagCommits = r.etag() != null ? r.etag() : "";
                        if (!baseline && StringUtils.hasText(oldCommitSha) && !oldCommitSha.equals(latest.sha)) {
                            boolean foundOld = false;
                            for (CommitInfo ci : all) {
                                if (oldCommitSha.equals(ci.sha)) { foundOld = true; break; }
                                newCommits.add(ci);
                            }
                            commitsOverflow = !foundOld;
                        }
                        repoDirty = true;
                    }
                } catch (GitHubRateLimitException e) {
                    anyError = true;
                    allNotModified = false;
                    hitRateLimit = true;
                    rateLimitResetAt = e.resetAt;
                    errs.add(e.getMessage());
                    log.warn("GitHub 监控拉取 commits 触发配额限流 repo={}/{}：{}", owner, repo, e.getMessage());
                } catch (Exception e) {
                    anyError = true;
                    allNotModified = false;
                    String r = shortReason(e);
                    if (!errs.contains(r)) errs.add(r);
                    log.warn("GitHub 监控拉取 commits 失败 repo={}/{}：{}", owner, repo, r);
                }

                // 2. 拉最新 releases（维护游标；304 直接跳过；已触发配额限流则跳过不再发请求）
                ReleaseInfo latestRelease = null;
                boolean newReleaseFound = false;
                if (!hitRateLimit) {
                    try {
                        ApiResp r = fetchGithub(
                                "https://api.github.com/repos/" + owner + "/" + repo + "/releases?per_page=10",
                                token, baseline ? "" : n(g.etagReleases));
                        if (r.status() == 304) {
                            // 无变化
                        } else {
                            allNotModified = false;
                            if (!r.body().isArray()) {
                                throw new ServiceException("releases 返回格式异常");
                            }
                            for (JsonNode node : r.body()) {
                                if (node.path("draft").asBoolean(false)) continue;
                                String tag = node.path("tag_name").asText("").trim();
                                if (tag.isEmpty()) continue;
                                String name = node.path("name").asText("").trim();
                                String body = node.path("body").asText("");
                                Instant publishedAt = parseInstant(node.path("published_at").asText(""));
                                latestRelease = new ReleaseInfo(tag, name.isEmpty() ? tag : name,
                                        node.path("html_url").asText(""), body, publishedAt,
                                        node.path("prerelease").asBoolean(false));
                                break;
                            }
                            String currentTag = latestRelease != null ? latestRelease.tag : "";
                            if (latestRelease != null) {
                                g.lastReleaseTag = latestRelease.tag;
                                g.lastReleaseName = latestRelease.name;
                                g.lastReleaseUrl = latestRelease.url;
                            }
                            g.etagReleases = r.etag() != null ? r.etag() : "";
                            if (!baseline && !currentTag.isEmpty() && !currentTag.equals(oldReleaseTag)) {
                                newReleaseFound = true;
                            }
                            repoDirty = true;
                        }
                    } catch (GitHubRateLimitException e) {
                        anyError = true;
                        allNotModified = false;
                        hitRateLimit = true;
                        rateLimitResetAt = e.resetAt;
                        errs.add(e.getMessage());
                        log.warn("GitHub 监控拉取 releases 触发配额限流 repo={}/{}：{}", owner, repo, e.getMessage());
                    } catch (Exception e) {
                        anyError = true;
                        allNotModified = false;
                        String r = shortReason(e);
                        if (!errs.contains(r)) errs.add(r);
                        log.warn("GitHub 监控拉取 releases 失败 repo={}/{}：{}", owner, repo, r);
                    }
                }

                if (anyError) {
                    failCount++;
                    String reasonText = errs.isEmpty() ? "未知错误" : String.join("；", errs);
                    failures.add(owner + "/" + repo + "（" + reasonText + "）");
                    // 出错仓库仍保存已拉到的部分游标推进，避免下次重拉已成功部分
                    if (repoDirty) repos.save(g);
                    if (hitRateLimit) {
                        // 配额已耗尽，立即中止本轮剩余仓库请求
                        roundRateLimited = true;
                        roundResetAt = rateLimitResetAt;
                        break;
                    }
                    continue;
                }
                okCount++;
                if (allNotModified) notModifiedCount++;

                if (baseline) {
                    g.baselineDone = "1";
                    baselineCount++;
                    repos.save(g);
                    continue;
                }

                Set<String> effectiveEvents = events.isEmpty() ? Set.of("commit", "release") : events;
                boolean pushRelease = newReleaseFound && latestRelease != null && effectiveEvents.contains("release");
                boolean pushCommits = !newCommits.isEmpty() && effectiveEvents.contains("commit");

                if (pushRelease) {
                    String title = owner + "/" + repo + " 发布新版本 " + latestRelease.tag;
                    String bellText = buildReleaseBellText(latestRelease);
                    String noticeBody = buildReleaseNoticeBody(owner, repo, latestRelease,
                            pushCommits ? newCommits.size() : 0, commitsOverflow);
                    saveNoticeRecord(title, noticeBody, "github-watch:release:" + g.id + ":" + latestRelease.tag);
                    noticePush.broadcastNoticeWithLink(title, "1", bellText,
                            "github-release-" + g.id + "-" + latestRelease.tag, LINK_URL, BIZ_TYPE);
                    releasePushCount++;
                    externalItems.add(new String[]{title, bellText});
                }
                if (pushCommits && !pushRelease) {
                    int cnt = newCommits.size();
                    String countText = commitsOverflow ? cnt + "+" : String.valueOf(cnt);
                    String title = (cnt == 1 && !commitsOverflow)
                            ? owner + "/" + repo + " 有新提交"
                            : owner + "/" + repo + " 有 " + countText + " 个新提交";
                    String bellText = buildCommitBellText(newCommits, commitsOverflow);
                    String noticeBody = buildCommitNoticeBody(owner, repo, newCommits, commitsOverflow);
                    String shaPrefix = newCommits.get(0).sha.substring(0, Math.min(12, newCommits.get(0).sha.length()));
                    saveNoticeRecord(title, noticeBody, "github-watch:commit:" + g.id + ":" + shaPrefix);
                    noticePush.broadcastNoticeWithLink(title, "1", bellText,
                            "github-commit-" + g.id + "-" + shaPrefix, LINK_URL, BIZ_TYPE);
                    commitPushCount++;
                    externalItems.add(new String[]{title, bellText});
                }

                // 仅在发现新发版时顺带刷新一次 stars/简介/语言（普通 commit 不额外消耗配额）
                if (newReleaseFound) {
                    refreshRepoMeta(g, owner, repo, token);
                }
                if (repoDirty) repos.save(g);
            } catch (Exception e) {
                failCount++;
                String r = shortReason(e);
                failures.add(label + "（" + r + "）");
                log.warn("GitHub 仓库巡检失败 label={} 原因={}", label, r);
            }
        }

        String webhookError = null;
        if (!externalItems.isEmpty() && StringUtils.hasText(cfg.webhookUrl)) {
            String extTitle = externalItems.size() == 1 ? externalItems.get(0)[0]
                    : "GitHub 项目更新提醒（共 " + externalItems.size() + " 条）";
            StringBuilder extText = new StringBuilder();
            int maxLines = Math.min(externalItems.size(), 10);
            for (int i = 0; i < maxLines; i++) {
                extText.append(i + 1).append(". ").append(externalItems.get(i)[0]).append("\n")
                        .append(externalItems.get(i)[1]).append("\n\n");
            }
            if (externalItems.size() > maxLines) extText.append("……其余更新请前往工作台「通知公告」查看。\n");
            extText.append("可在工作台「GitHub 项目管理」查看仓库详情。");
            webhookError = webhookNotifier.send(cfg.webhookUrl, trim(cfg.webhookSecret),
                    extTitle, extText.toString().trim(), BIZ_TYPE);
        }

        String summary;
        if (roundRateLimited) {
            lastRunRateLimited = true;
            int checkedNow = okCount + failCount;
            summary = "GitHub 接口配额限流：本轮中止（已检查 " + checkedNow + "/" + targets.size()
                    + " 个仓库，成功 " + okCount + "，失败 " + failCount + "）";
            if (!failures.isEmpty()) summary += "；原因：" + failures.get(0);
            if (roundResetAt != null) {
                summary += "；预计 " + formatHm(roundResetAt) + " 重置并自动补跑";
            }
            summary += "，配置 GitHub Token 可享 5000 次/小时独立额度";
        } else {
            lastRunRateLimited = false;
            summary = buildSummary(targets.size(), okCount, failCount, baselineCount, notModifiedCount,
                    releasePushCount, commitPushCount, webhookError, failures);
        }
        if (webhookError != null && roundRateLimited) {
            summary += "；外部 Webhook 推送失败(" + webhookError + ")";
        }
        if (summary.length() > 480) summary = summary.substring(0, 480) + "…";
        cfg.lastCheckTime = Instant.now();
        cfg.lastStatus = summary;
        cfg.updateTime = Instant.now();
        configs.save(cfg);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("summary", summary);
        result.put("checked", targets.size());
        result.put("okCount", okCount);
        result.put("failCount", failCount);
        result.put("baselineCount", baselineCount);
        result.put("notModifiedCount", notModifiedCount);
        result.put("releasePushCount", releasePushCount);
        result.put("commitPushCount", commitPushCount);
        result.put("webhookError", webhookError);
        result.put("rateLimited", roundRateLimited);
        return result;
    }

    private String buildSummary(int total, int ok, int fail, int baseline, int notModified,
                                int relPush, int commitPush, String webhookError, List<String> failures) {
        StringBuilder sb = new StringBuilder();
        sb.append("检查 ").append(total).append(" 个监控仓库（成功 ").append(ok).append("，失败 ").append(fail).append("）");
        if (baseline > 0) sb.append("，新建基线 ").append(baseline).append(" 个");
        if (relPush + commitPush > 0) {
            sb.append("，推送发版 ").append(relPush).append(" 条、提交 ").append(commitPush).append(" 条");
        } else if (fail == 0) {
            sb.append("，无新发布/新提交动态");
        }
        if (fail > 0 && !failures.isEmpty()) {
            sb.append("；失败：").append(String.join("、", failures.stream().limit(3).toList()));
        }
        if (webhookError != null) sb.append("；外部 Webhook 推送失败(").append(webhookError).append(")");
        return sb.toString();
    }

    // ---------- 远端 GitHub 接口与解析 ----------

    private record ApiResp(int status, String etag, JsonNode body) {}

    /** 配额限流专用异常：携带窗口重置时间，用于本轮熔断与后续调度避让 */
    private static class GitHubRateLimitException extends RuntimeException {
        final Instant resetAt;
        GitHubRateLimitException(String message, Instant resetAt) {
            super(message);
            this.resetAt = resetAt;
        }
    }

    /** 把底层异常转为可展示给用户的简短中文原因（剔除 URL，防止误带敏感信息） */
    private String shortReason(Throwable e) {
        if (e instanceof GitHubRateLimitException) return e.getMessage();
        if (e instanceof ServiceException && StringUtils.hasText(e.getMessage())) {
            String m = e.getMessage().replaceAll("https?://\\S+", "[链接]");
            return m.length() > 60 ? m.substring(0, 60) + "…" : m;
        }
        String name = e.getClass().getSimpleName();
        if (name.contains("Timeout")) return "请求 GitHub 超时，请稍后重试";
        if (name.contains("Connect")) return "无法连接 GitHub，请检查网络";
        return "请求异常(" + name + ")";
    }

    private ApiResp fetchGithub(String url, String token, String etag) throws Exception {
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("Accept", "application/vnd.github+json")
                .header("X-GitHub-Api-Version", "2022-11-28")
                .header("User-Agent", "workbench-admin")
                .GET();
        if (StringUtils.hasText(token)) rb.header("Authorization", "Bearer " + token);
        if (StringUtils.hasText(etag)) rb.header("If-None-Match", etag);

        HttpResponse<String> resp = HTTP.send(rb.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        int code = resp.statusCode();
        String newEtag = resp.headers().firstValue("ETag").orElse("");
        if (code == 304) return new ApiResp(304, etag, null);
        if (code == 200) return new ApiResp(200, newEtag, JSON.readTree(resp.body()));
        if (code == 404) throw new ServiceException("仓库不存在或无权限访问(404)，私有仓库需配置 Token");
        if (code == 401) throw new ServiceException("GitHub Token 无效或已过期(401)");
        if (code == 403 || code == 429) {
            String remaining = resp.headers().firstValue("x-ratelimit-remaining").orElse("");
            String retryAfter = resp.headers().firstValue("Retry-After").orElse("");
            String resetHeader = resp.headers().firstValue("x-ratelimit-reset").orElse("");
            Instant resetAt = null;
            try {
                if (!resetHeader.isBlank()) resetAt = Instant.ofEpochSecond(Long.parseLong(resetHeader.trim()));
            } catch (Exception ignored) {}
            if (resetAt == null) {
                long sec = 900;
                try {
                    if (!retryAfter.isBlank()) sec = Long.parseLong(retryAfter.trim());
                } catch (Exception ignored) {}
                resetAt = Instant.now().plusSeconds(Math.max(60, sec));
            }
            if ("0".equals(remaining) || !retryAfter.isBlank()) {
                throw new GitHubRateLimitException("接口配额已用尽（限流至 " + formatHm(resetAt) + "）", resetAt);
            }
            throw new ServiceException("GitHub 访问受限(HTTP " + code + ")，触发临时风控，请降低巡检频率");
        }
        throw new ServiceException("GitHub 接口返回异常(HTTP " + code + ")");
    }

    private record CommitInfo(String sha, String message, Instant date, String url) {}
    private record ReleaseInfo(String tag, String name, String url, String body, Instant publishedAt, boolean prerelease) {}

    private List<CommitInfo> parseCommits(JsonNode arr) {
        List<CommitInfo> out = new ArrayList<>();
        for (JsonNode node : arr) {
            String sha = node.path("sha").asText("");
            if (sha.isEmpty()) continue;
            JsonNode commit = node.path("commit");
            String msg = commit.path("message").asText("").split("\\r?\\n")[0].trim();
            if (msg.length() > 200) msg = msg.substring(0, 200);
            String dateStr = commit.path("committer").path("date").asText("");
            if (dateStr.isEmpty()) dateStr = commit.path("author").path("date").asText("");
            out.add(new CommitInfo(sha, msg, parseInstant(dateStr), node.path("html_url").asText("")));
        }
        if (out.isEmpty()) throw new ServiceException("commits 列表解析为空");
        return out;
    }

    private void refreshRepoMeta(GitHubRepoEntity g, String owner, String repo, String token) {
        try {
            ApiResp r = fetchGithub("https://api.github.com/repos/" + owner + "/" + repo, token, "");
            if (r.status() == 200 && r.body().isObject()) {
                JsonNode root = r.body();
                g.stars = root.path("stargazers_count").asInt(g.stars == null ? 0 : g.stars);
                String desc = root.path("description").isNull() ? "" : root.path("description").asText("");
                if (StringUtils.hasText(desc)) g.description = desc.length() > 1000 ? desc.substring(0, 1000) : desc;
                String lang = root.path("language").isNull() ? "" : root.path("language").asText("");
                if (StringUtils.hasText(lang)) g.language = lang;
                g.updateTime = Instant.now();
            }
        } catch (Exception e) {
            log.warn("GitHub 监控顺带刷新仓库元信息失败 repo={}/{}：{}", owner, repo, shortReason(e));
        }
    }

    private String[] resolveOwnerRepo(GitHubRepoEntity g) {
        String[] parsed = GitHubRemoteFetcher.parseOwnerRepo(g.repoUrl);
        // 修复历史遗留的 owner/repoName 为空或与 URL 不一致的记录（如手动添加未解析的仓库）
        if (!parsed[0].equals(trim(g.owner)) || !parsed[1].equals(trim(g.repoName))) {
            g.owner = parsed[0];
            g.repoName = parsed[1];
        }
        return parsed;
    }

    // ---------- 文案与落库 ----------

    private String buildReleaseBellText(ReleaseInfo r) {
        StringBuilder sb = new StringBuilder();
        sb.append(r.prerelease ? "预发布" : "正式版");
        if (!r.name.equals(r.tag)) sb.append(" · ").append(r.name);
        String cleanBody = cleanSnippet(r.body, 80);
        if (!cleanBody.isEmpty()) sb.append("：").append(cleanBody);
        return sb.toString();
    }

    private String buildReleaseNoticeBody(String owner, String repo, ReleaseInfo r, int extraCommits, boolean overflow) {
        StringBuilder sb = new StringBuilder();
        sb.append("仓库 ").append(owner).append('/').append(repo).append(" 发布了新版本").append(r.prerelease ? "（预发布）" : "").append("。\n\n");
        sb.append("· 版本号（Tag）：").append(r.tag).append("\n");
        sb.append("· 版本标题：").append(r.name).append("\n");
        sb.append("· 发布时间：").append(r.publishedAt != null ? TS_FMT.format(r.publishedAt.atZone(ZoneId.of("Asia/Shanghai"))) : "-").append("\n");
        sb.append("· 发布链接：").append(r.url).append("\n\n");
        String body = r.body == null ? "" : r.body.trim();
        if (body.length() > 800) body = body.substring(0, 800) + "……";
        sb.append("发版说明：\n").append(body.isEmpty() ? "（作者未填写 Release Notes）" : body).append("\n\n");
        if (extraCommits > 0) {
            sb.append("注：同一巡检周期内还包含 ").append(overflow ? extraCommits + "+" : extraCommits)
                    .append(" 个新提交，已合并进本条发版通知，不再重复推送。\n");
        }
        sb.append("提示：点击右上角铃铛中的该消息可直达「GitHub 项目管理」页。");
        return sb.toString();
    }

    private String buildCommitBellText(List<CommitInfo> commits, boolean overflow) {
        CommitInfo first = commits.get(0);
        String sha7 = first.sha.substring(0, Math.min(7, first.sha.length()));
        if (commits.size() == 1 && !overflow) {
            return cleanSnippet(first.message, 100) + "（" + sha7 + "）";
        }
        String countText = overflow ? commits.size() + "+" : String.valueOf(commits.size());
        return "最新：" + cleanSnippet(first.message, 70) + "（" + sha7 + "）等 " + countText + " 个新提交";
    }

    private String buildCommitNoticeBody(String owner, String repo, List<CommitInfo> commits, boolean overflow) {
        StringBuilder sb = new StringBuilder();
        sb.append("仓库 ").append(owner).append('/').append(repo).append(" 的默认分支有新代码提交。\n\n");
        sb.append("本次新增提交：\n");
        int i = 1;
        for (CommitInfo c : commits) {
            sb.append(i++).append(". [").append(c.sha, 0, Math.min(7, c.sha.length())).append("] ").append(c.message).append("\n");
        }
        if (overflow) sb.append("……提交较多（超过 10 个），完整记录请查看下方提交历史链接。\n");
        sb.append("\n最新提交链接：").append(commits.get(0).url).append("\n");
        sb.append("提交历史：").append("https://github.com/").append(owner).append('/').append(repo).append("/commits");
        return sb.toString();
    }

    private void saveNoticeRecord(String title, String content, String remark) {
        try {
            SysNoticeEntity n = new SysNoticeEntity();
            n.noticeTitle = title.length() > 100 ? title.substring(0, 100) : title;
            n.noticeType = "1";
            n.noticeContent = content;
            n.status = "0";
            n.createBy = "GitHub 项目监控";
            n.createTime = Instant.now();
            n.remark = remark.length() > 500 ? remark.substring(0, 500) : remark;
            sysNotices.save(n);
        } catch (Exception e) {
            log.warn("GitHub 监控写入通知公告表失败：{}", e.getMessage());
        }
    }

    /** 测试推送：写通知公告 + 发在线铃铛（不触发数据库未读游标变更）；可选测外部 Webhook */
    public Map<String, Object> testPush(String webhookUrl, String webhookSecret) {
        String nowSuffix = String.valueOf(System.currentTimeMillis());
        String body = "这是一条 GitHub 项目作者更新监控的测试通知。\n\n"
                + "推送时间：" + TS_FMT.format(Instant.now().atZone(ZoneId.of("Asia/Shanghai"))) + "\n"
                + "说明：收到这条通知即代表「通知公告」落库、右上角铃铛实时推送均正常。\n"
                + "后续已监控仓库发布新版本（Release）或推送新代码提交（Commit）时，也会以这种方式提醒你。";
        saveNoticeRecord("GitHub 更新监控测试推送", body, "github-watch:test");
        noticePush.broadcastNoticeWithLink("GitHub 更新监控测试推送", "1",
                "这是一条测试消息：GitHub 作者更新监控的站内推送通道正常，有新发版或新提交时会这样提醒你。",
                "github-watch-test-" + nowSuffix, LINK_URL, BIZ_TYPE);

        GitHubWatchConfigEntity cfg = getOrCreateConfig();
        String url = webhookUrl != null ? webhookUrl.trim() : trim(cfg.webhookUrl);
        String secret = webhookSecret != null ? webhookSecret.trim() : trim(cfg.webhookSecret);
        String webhookError = null;
        if (StringUtils.hasText(url)) {
            webhookError = webhookNotifier.send(url, secret, "GitHub 更新监控测试推送",
                    "GitHub 作者更新监控外部 Webhook 测试成功！后续监控仓库发版或新提交将通过此渠道推送给你。",
                    BIZ_TYPE);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("webhookTested", StringUtils.hasText(url));
        out.put("webhookError", webhookError);
        out.put("message", webhookError == null
                ? (StringUtils.hasText(url) ? "站内测试推送与外部 Webhook 测试均已发送" : "站内测试推送已发送（未配置外部 Webhook）")
                : "站内测试推送已发送，但外部 Webhook 失败：" + webhookError);
        return out;
    }

    // ---------- 工具方法 ----------

    private static String normalizeEvents(String raw) {
        Set<String> set = parseEvents(raw);
        List<String> ordered = new ArrayList<>();
        if (set.contains("commit")) ordered.add("commit");
        if (set.contains("release")) ordered.add("release");
        return String.join(",", ordered);
    }

    private static Set<String> parseEvents(String raw) {
        Set<String> set = new HashSet<>();
        for (String s : trim(raw).split(",")) {
            String t = s.trim();
            if ("commit".equals(t) || "release".equals(t)) set.add(t);
        }
        return set;
    }

    private static String cleanSnippet(String s, int max) {
        if (s == null) return "";
        String clean = s.replaceAll("(?m)^\\s*#+\\s*", "").replaceAll("\\s+", " ").trim();
        return clean.length() > max ? clean.substring(0, max) + "…" : clean;
    }

    private static Instant parseInstant(String s) {
        if (!StringUtils.hasText(s)) return null;
        try { return Instant.parse(s.trim()); } catch (Exception e) { return null; }
    }

    private static String trim(String s) { return s == null ? "" : s.trim(); }
    private static String n(String s) { return s == null ? "" : s; }
}
