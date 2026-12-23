package com.workbench.api.kb;

import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * vector_store 读写封装（对齐 personal-work 约定）：
 * 写入只经 VectorStore；metadata 的 kb_space_id / kb_document_id / chunk_no 一律 String；
 * 删除按 metadata 直查 SQL（VectorStore 仅支持按 id 删）。
 */
@Service
public class KbVectorService {

    private final VectorStore vectorStore;
    private final JdbcTemplate jdbcTemplate;
    private final org.springframework.ai.embedding.EmbeddingModel embeddingModel;

    public KbVectorService(VectorStore vectorStore, JdbcTemplate jdbcTemplate,
                           org.springframework.ai.embedding.EmbeddingModel embeddingModel) {
        this.vectorStore = vectorStore;
        this.jdbcTemplate = jdbcTemplate;
        this.embeddingModel = embeddingModel;
    }

    /** 入库一批分块（metadata 记录空间/文档/序号/文件名） */
    public void add(Long spaceId, Long documentId, String fileName, List<String> chunks) {
        List<Document> docs = new java.util.ArrayList<>();
        for (int i = 0; i < chunks.size(); i++) {
            Map<String, Object> meta = new HashMap<>();
            meta.put("kb_space_id", String.valueOf(spaceId));
            meta.put("kb_document_id", String.valueOf(documentId));
            meta.put("chunk_no", String.valueOf(i));
            meta.put("file_name", fileName == null ? "" : fileName);
            meta.put("tokens", CjkTokenizer.tokenize(chunks.get(i)));
            docs.add(new Document(chunks.get(i), meta));
        }
        vectorStore.add(docs);
    }

    /** 删除一个文档的全部向量 */
    public void deleteByDocument(Long documentId) {
        jdbcTemplate.update(
                "delete from vector_store where metadata->>'kb_document_id' = ?",
                String.valueOf(documentId));
    }

    /** 删除多个文档的全部向量 */
    public void deleteByDocuments(List<Long> documentIds) {
        for (Long id : documentIds) deleteByDocument(id);
    }

    /** 相似检索：限定空间集合（空集合 = 全部启用空间），metadata 随 Document 返回 */
    public List<Document> search(String query, int topK, List<Long> spaceIds) {
        FilterExpressionBuilder b = new FilterExpressionBuilder();
        SearchRequest.Builder req = SearchRequest.builder()
                .query(query)
                .topK(Math.max(topK, 1));
        if (spaceIds != null && !spaceIds.isEmpty()) {
            List<String> ids = spaceIds.stream().map(String::valueOf).toList();
            req.filterExpression(b.in("kb_space_id", ids.toArray()).build());
        }
        return vectorStore.similaritySearch(req.build());
    }

    // ---------- 混合检索（移植 personal-work HybridRetriever，简化版） ----------
    // 语义 CTE（pgvector cosine + 距离阈值）+ 关键词 CTE（metadata.tokens 的 PG FTS）
    // → FULL JOIN + RRF(1/(k+rank)) 融合。embedding 不可用时自动降级纯关键词分支。

    private static final double DISTANCE_THRESHOLD = 0.85;
    private static final int RRF_K = 60;
    private static final double SEMANTIC_WEIGHT = 0.7;
    private static final double KEYWORD_WEIGHT = 0.5;

    /** 混合检索：语义 + 关键词 RRF 融合；embedding 不可用时降级纯关键词。 */
    public List<Document> hybridSearch(String query, int topK, List<Long> spaceIds) {
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) return List.of();
        int k = Math.max(topK, 1);
        int recallK = Math.max(k * 3, 12);
        String queryTokens = CjkTokenizer.tokenize(q);
        String tsQuery = CjkTokenizer.toTsQuery(queryTokens);
        if (tsQuery.isBlank()) return List.of();

        // query embedding：失败（未配 key/厂商异常）降级纯关键词
        String queryVec = null;
        try {
            float[] vec = embeddingModel.embed(q);
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < vec.length; i++) {
                if (i > 0) sb.append(',');
                sb.append(vec[i]);
            }
            sb.append(']');
            queryVec = sb.toString();
        } catch (Exception ignored) {
            // 降级：仅关键词分支
        }
        boolean hasVec = queryVec != null;
        boolean filterSpace = spaceIds != null && !spaceIds.isEmpty();
        String spaceFilter = filterSpace
                ? " AND metadata->>'kb_space_id' IN (" + String.join(",", spaceIds.stream().map(id -> "?").toList()) + ") "
                : " ";

        StringBuilder sql = new StringBuilder("WITH ");
        List<Object> args = new java.util.ArrayList<>();

        if (hasVec) {
            sql.append("semantic AS (SELECT id, ROW_NUMBER() OVER () AS rn FROM vector_store ")
               .append("WHERE embedding <=> CAST(? AS vector) < ?")
               .append(spaceFilter)
               .append("ORDER BY embedding <=> CAST(? AS vector) LIMIT ?) , ");
            args.add(queryVec);
            args.add(DISTANCE_THRESHOLD);
            if (filterSpace) args.addAll(spaceIds.stream().map(String::valueOf).toList());
            args.add(queryVec);
            args.add(recallK);
        }

        sql.append("keyword AS (SELECT id, ROW_NUMBER() OVER (")
           .append("ORDER BY ts_rank(to_tsvector('simple', coalesce(metadata->>'tokens','')), to_tsquery('simple', ?)) DESC) AS rn ")
           .append("FROM vector_store WHERE to_tsvector('simple', coalesce(metadata->>'tokens','')) @@ to_tsquery('simple', ?) ")
           .append(spaceFilter)
           .append("ORDER BY rn LIMIT ?) ");
        args.add(tsQuery);
        args.add(tsQuery);
        if (filterSpace) args.addAll(spaceIds.stream().map(String::valueOf).toList());
        args.add(recallK);

        if (hasVec) {
            sql.append("SELECT CAST(v.id AS text) AS id, v.content AS content, v.metadata AS metadata, ")
               .append("COALESCE(? * 1.0 / (? + s.rn), 0) + COALESCE(? * 1.0 / (? + k.rn), 0) AS score, ")
               .append("(s.rn IS NOT NULL) AS hit_semantic, (k.rn IS NOT NULL) AS hit_keyword ")
               .append("FROM semantic s FULL JOIN keyword k ON s.id = k.id ")
               .append("JOIN vector_store v ON v.id = COALESCE(s.id, k.id) ")
               .append("ORDER BY score DESC LIMIT ?");
            args.add(SEMANTIC_WEIGHT);
            args.add(RRF_K);
            args.add(KEYWORD_WEIGHT);
            args.add(RRF_K);
            args.add(k);
        } else {
            sql.append("SELECT CAST(v.id AS text) AS id, v.content AS content, v.metadata AS metadata, ")
               .append("? * 1.0 / (? + k.rn) AS score, false AS hit_semantic, true AS hit_keyword ")
               .append("FROM keyword k JOIN vector_store v ON v.id = k.id ")
               .append("ORDER BY score DESC LIMIT ?");
            args.add(KEYWORD_WEIGHT);
            args.add(RRF_K);
            args.add(k);
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), args.toArray());
        List<Document> out = new java.util.ArrayList<>();
        for (Map<String, Object> r : rows) {
            String id = String.valueOf(r.get("id"));
            String content = String.valueOf(r.get("content"));
            Map<String, Object> meta = parseMetadata(r.get("metadata"));
            meta.put("rrf_score", String.valueOf(r.get("score")));
            meta.put("hit_semantic", Boolean.TRUE.equals(r.get("hit_semantic")));
            meta.put("hit_keyword", Boolean.TRUE.equals(r.get("hit_keyword")));
            out.add(new Document(id, content, meta));
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseMetadata(Object raw) {
        if (raw == null) return new HashMap<>();
        if (raw instanceof Map<?, ?> m) {
            Map<String, Object> out = new HashMap<>();
            m.forEach((k, v) -> out.put(String.valueOf(k), v));
            return out;
        }
        try {
            return new tools.jackson.databind.ObjectMapper()
                    .readValue(String.valueOf(raw), Map.class);
        } catch (Exception e) {
            return new HashMap<>();
        }
    }

    /** 存量数据 tokens 刷新（历史摄取无 tokens 元数据）；返回刷新条数 */
    public int reindexTokens() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, content FROM vector_store WHERE coalesce(metadata->>'tokens','') = ''");
        int n = 0;
        for (Map<String, Object> r : rows) {
            String tokens = CjkTokenizer.tokenize(String.valueOf(r.get("content")));
            jdbcTemplate.update(
                    "UPDATE vector_store SET metadata = metadata || jsonb_build_object('tokens', ?) WHERE id = ?",
                    tokens, String.valueOf(r.get("id")));
            n++;
        }
        return n;
    }
}
