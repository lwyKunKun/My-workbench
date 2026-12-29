package com.workbench.api.admin;

import com.workbench.infra.ai.AiUsageLogEntity;
import com.workbench.infra.ai.AiUsageLogJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * AI 用量记录：落库与今日聚合（对齐 personal-work）。
 * 任何异常只 warn 不上抛——统计属于旁路，不影响主业务。
 */
@Service
public class AiUsageService {

    private static final Logger log = LoggerFactory.getLogger(AiUsageService.class);

    private final AiUsageLogJpa usageLogs;

    public AiUsageService(AiUsageLogJpa usageLogs) {
        this.usageLogs = usageLogs;
    }

    /** 单次调用记账（featureCode 为空直接忽略） */
    public void record(RecordCmd cmd) {
        if (cmd == null || !StringUtils.hasText(cmd.featureCode())) return;
        try {
            AiUsageLogEntity row = new AiUsageLogEntity();
            row.featureCode = cmd.featureCode();
            row.modelId = cmd.modelId();
            row.modelName = StringUtils.hasText(cmd.modelName()) ? cmd.modelName() : "";
            row.providerCode = StringUtils.hasText(cmd.providerCode()) ? cmd.providerCode() : "";
            row.userId = cmd.userId();
            row.promptTokens = Math.max(nvl(cmd.promptTokens()), 0);
            row.completionTokens = Math.max(nvl(cmd.completionTokens()), 0);
            long total = Math.max(nvl(cmd.totalTokens()), 0);
            if (total == 0) total = row.promptTokens + row.completionTokens;
            row.totalTokens = total;
            row.callCount = Math.max(cmd.callCount() == null ? 1 : cmd.callCount(), 1);
            row.durationMs = Math.max(nvl(cmd.durationMs()), 0);
            row.statDate = LocalDate.now();
            row.createTime = Instant.now();
            usageLogs.save(row);
        } catch (Exception e) {
            log.warn("AI 用量记录落库失败(feature={}): {}", cmd.featureCode(), e.getMessage());
        }
    }

    /**
     * 从 Spring AI ChatResponse 提取 usage 并记账。
     * 供应商未回 usage 时仍记 1 次调用（token 为 0），避免「用了但今日面板永远 0」。
     */
    public void recordChat(String featureCode, Long modelId, String modelName,
                           org.springframework.ai.chat.model.ChatResponse response, long startedAtMs) {
        var usage = response == null || response.getMetadata() == null ? null : response.getMetadata().getUsage();
        long pt = usage == null || usage.getPromptTokens() == null ? 0L : usage.getPromptTokens();
        long ct = usage == null || usage.getCompletionTokens() == null ? 0L : usage.getCompletionTokens();
        long tt = usage == null || usage.getTotalTokens() == null ? 0L : usage.getTotalTokens();
        record(RecordCmd.of(featureCode, modelId, modelName, pt, ct, tt, System.currentTimeMillis() - startedAtMs));
    }

    public record RecordCmd(String featureCode, Long modelId, String modelName, String providerCode,
                            Long userId, Long promptTokens, Long completionTokens, Long totalTokens,
                            Integer callCount, Long durationMs) {
        public static RecordCmd of(String featureCode, Long modelId, String modelName,
                                   Long promptTokens, Long completionTokens, Long totalTokens, Long durationMs) {
            return new RecordCmd(featureCode, modelId, modelName, "", null,
                    promptTokens, completionTokens, totalTokens, 1, durationMs);
        }
    }

    /** 今日统计（全局口径）：总量 + 按「功能码+模型名」分组，组内按总 token 降序 */
    public Map<String, Object> todayStats() {
        Map<String, Object> vo = new LinkedHashMap<>();
        vo.put("date", LocalDate.now().toString());
        // 无数据时也返回 0，避免前端只拿到 date 后显示空白/undefined
        vo.put("promptTokens", 0L);
        vo.put("completionTokens", 0L);
        vo.put("totalTokens", 0L);
        vo.put("callCount", 0L);
        vo.put("items", List.of());
        try {
            List<AiUsageLogEntity> rows = usageLogs.findByStatDate(LocalDate.now());
            aggregate(vo, rows);
        } catch (Exception e) {
            log.warn("AI 用量今日统计查询失败: {}", e.getMessage());
        }
        return vo;
    }

    private void aggregate(Map<String, Object> vo, List<AiUsageLogEntity> rows) {
        if (rows == null || rows.isEmpty()) return;
        long prompt = 0, completion = 0, total = 0, calls = 0;
        Map<String, Map<String, Object>> items = new LinkedHashMap<>();
        for (AiUsageLogEntity row : rows) {
            long p = nvl(row.promptTokens), c = nvl(row.completionTokens), t = nvl(row.totalTokens);
            long cc = row.callCount == null ? 1 : row.callCount;
            prompt += p;
            completion += c;
            total += t;
            calls += cc;

            String key = row.featureCode + "|" + (row.modelName == null ? "" : row.modelName);
            Map<String, Object> item = items.computeIfAbsent(key, k -> {
                Map<String, Object> created = new LinkedHashMap<>();
                created.put("featureCode", row.featureCode);
                created.put("featureName", featureDisplayName(row.featureCode));
                created.put("modelName", row.modelName == null ? "" : row.modelName);
                created.put("calls", 0L);
                created.put("promptTokens", 0L);
                created.put("completionTokens", 0L);
                created.put("totalTokens", 0L);
                return created;
            });
            item.put("calls", nvl((Number) item.get("calls")) + cc);
            item.put("promptTokens", nvl((Number) item.get("promptTokens")) + p);
            item.put("completionTokens", nvl((Number) item.get("completionTokens")) + c);
            item.put("totalTokens", nvl((Number) item.get("totalTokens")) + t);
        }
        vo.put("promptTokens", prompt);
        vo.put("completionTokens", completion);
        vo.put("totalTokens", total);
        vo.put("callCount", calls);
        List<Map<String, Object>> list = new ArrayList<>(items.values());
        list.sort(Comparator.comparingLong(m -> -nvl((Number) m.get("totalTokens"))));
        vo.put("items", list);
    }

    /** 功能码中文名（对齐 personal-work AiUsageFeatureCodes） */
    static String featureDisplayName(String code) {
        return switch (code == null ? "" : code) {
            case "kb_chat_answer" -> "知识库问答";
            case "kb_query_rewrite" -> "多轮问题改写";
            case "kb_rerank" -> "检索重排";
            case "flash_merge" -> "闪念合并整理";
            case "flash_organize" -> "笔记整理";
            case "graph_plan" -> "图谱规划";
            case "image_generate" -> "AI 绘画";
            case "stock_report" -> "个股全维度报告";
            case "stock_ds_sync" -> "数据源同步解读";
            case "bookmark_organize" -> "网页收藏整理";
            case "embedding_query" -> "向量检索(查询)";
            case "embedding_ingest" -> "向量入库";
            default -> code == null ? "" : code;
        };
    }

    private static long nvl(Number v) {
        return v == null ? 0 : v.longValue();
    }
}
