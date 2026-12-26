package com.workbench.api.admin;

import com.workbench.api.kb.KbVectorService;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

/**
 * 知识库检索评测（对齐 personal-work /kb/eval/run）。
 * 从指定空间的真实语料切片中抽取片段生成测试问题，跑混合检索统计 hit@K、MRR 与标题召回率。
 */
@RestController
@RequestMapping("/kb/eval")
public class KbEvalController {

    private final JdbcTemplate jdbc;
    private final KbVectorService vectors;
    private final KbSpaceJpa spaces;

    public KbEvalController(JdbcTemplate jdbc, KbVectorService vectors, KbSpaceJpa spaces) {
        this.jdbc = jdbc;
        this.vectors = vectors;
        this.spaces = spaces;
    }

    @PostMapping("/run")
    public R<Map<String, Object>> run(@RequestParam Long spaceId) {
        SecurityUtils.getLoginUser();
        long start = System.currentTimeMillis();
        KbSpaceEntity space = spaces.findById(spaceId).orElseThrow(() -> new ServiceException("空间不存在"));
        int topK = space.topK == null || space.topK <= 0 ? 5 : space.topK;

        // 每篇文档取前 2 个非平凡切片，避免同一文档垄断评测集
        List<Map<String, Object>> rows = jdbc.queryForList("""
            SELECT content, metadata->>'kb_document_id' AS doc_id, metadata->>'file_name' AS file_name
            FROM vector_store
            WHERE metadata->>'kb_space_id' = ?
            ORDER BY CAST(metadata->>'kb_document_id' AS bigint), COALESCE(CAST(metadata->>'chunk_no' AS int), 0)
            LIMIT 400
            """, String.valueOf(spaceId));

        Map<String, Integer> perDoc = new HashMap<>();
        List<Map<String, Object>> samples = new ArrayList<>();
        Set<String> seenQuery = new HashSet<>();
        for (Map<String, Object> r : rows) {
            String content = String.valueOf(r.getOrDefault("content", ""));
            String docId = String.valueOf(r.getOrDefault("doc_id", ""));
            String fileName = String.valueOf(r.getOrDefault("file_name", ""));
            if (content.length() < 40 || docId.isBlank()) continue;
            int cnt = perDoc.getOrDefault(docId, 0);
            if (cnt >= 2) continue;
            String query = buildQuery(content);
            if (query.length() < 6 || !seenQuery.add(query)) continue;
            perDoc.put(docId, cnt + 1);
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("question", query);
            s.put("docId", docId);
            s.put("title", fileName);
            samples.add(s);
            if (samples.size() >= 20) break;
        }

        int caseCount = samples.size();
        int hitCount = 0;
        double mrrSum = 0;
        double recallSum = 0;
        List<Map<String, Object>> cases = new ArrayList<>();

        for (Map<String, Object> s : samples) {
            String question = (String) s.get("question");
            String expectDocId = (String) s.get("docId");
            String expectTitle = (String) s.get("title");
            var hits = vectors.hybridSearch(question, topK, List.of(spaceId));

            int firstRank = 0;
            Set<String> matchedTitles = new LinkedHashSet<>();
            List<Map<String, Object>> hitDetails = new ArrayList<>();
            for (int i = 0; i < hits.size(); i++) {
                var d = hits.get(i);
                Map<String, Object> meta = d.getMetadata();
                String hitDocId = String.valueOf(meta.getOrDefault("kb_document_id", ""));
                String hitTitle = String.valueOf(meta.getOrDefault("file_name", ""));
                boolean match = expectDocId.equals(hitDocId);
                if (match && firstRank == 0) firstRank = i + 1;
                if (hitTitle != null && !hitTitle.isBlank()) matchedTitles.add(hitTitle);
                Map<String, Object> hd = new LinkedHashMap<>();
                hd.put("rank", i + 1);
                hd.put("title", hitTitle);
                hd.put("documentTitle", hitTitle);
                hd.put("score", meta.get("score") != null ? meta.get("score") : meta.get("rrf_score"));
                hd.put("snippet", d.getText() == null ? "" : d.getText().substring(0, Math.min(80, d.getText().length())));
                hitDetails.add(hd);
            }

            boolean hit = firstRank > 0;
            double mrr = hit ? 1.0 / firstRank : 0.0;
            double recall = hit ? 1.0 : 0.0;
            if (hit) hitCount++;
            mrrSum += mrr;
            recallSum += recall;

            Map<String, Object> c = new LinkedHashMap<>();
            c.put("question", question);
            c.put("expectTitles", List.of(expectTitle));
            c.put("hit", hit);
            c.put("firstHitRank", firstRank);
            c.put("mrr", round(mrr));
            c.put("recall", round(recall));
            c.put("hits", hitDetails);
            cases.add(c);
        }

        Map<String, Object> report = new LinkedHashMap<>();
        report.put("caseCount", caseCount);
        report.put("hitCount", hitCount);
        report.put("hitRate", caseCount == 0 ? 0 : round((double) hitCount / caseCount));
        report.put("mrr", caseCount == 0 ? 0 : round(mrrSum / caseCount));
        report.put("recallRate", caseCount == 0 ? 0 : round(recallSum / caseCount));
        report.put("costMs", System.currentTimeMillis() - start);
        report.put("cases", cases);
        return R.ok(report);
    }

    /** 从切片正文提取一句自然查询（去掉 Markdown 标记，取 10~40 字的完整句段） */
    private static String buildQuery(String content) {
        String clean = content.replaceAll("(?m)^#{1,6}\\s*", "")
                .replaceAll("[*`|]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        String[] parts = clean.split("[。！？!?；;\\n]");
        for (String p : parts) {
            String s = p.trim();
            if (s.length() >= 10 && s.length() <= 60) return s;
        }
        return clean.length() > 40 ? clean.substring(0, 40) : clean;
    }

    private static double round(double v) { return Math.round(v * 1000.0) / 1000.0; }
}
