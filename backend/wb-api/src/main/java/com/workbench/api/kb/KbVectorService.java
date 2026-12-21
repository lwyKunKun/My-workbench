package com.workbench.api.kb;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.ai.document.Document;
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

    public KbVectorService(VectorStore vectorStore, JdbcTemplate jdbcTemplate) {
        this.vectorStore = vectorStore;
        this.jdbcTemplate = jdbcTemplate;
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
}
