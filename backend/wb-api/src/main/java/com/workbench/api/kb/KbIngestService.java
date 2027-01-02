package com.workbench.api.kb;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbDocumentEntity;
import com.workbench.infra.kb.KbDocumentJpa;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 知识库摄取：分块 → embedding → vector_store；同空间同 hash 覆盖更新。 */
@Service
public class KbIngestService {

    private static final Logger log = LoggerFactory.getLogger(KbIngestService.class);

    private final KbSpaceJpa spaces;
    private final KbDocumentJpa documents;
    private final KbVectorService vectors;
    private final JdbcTemplate jdbc;
    private final String wikiRootConfig;

    public KbIngestService(KbSpaceJpa spaces, KbDocumentJpa documents, KbVectorService vectors, JdbcTemplate jdbc,
                           @Value("${workbench.wiki-root:}") String wikiRootConfig) {
        this.spaces = spaces;
        this.documents = documents;
        this.vectors = vectors;
        this.jdbc = jdbc;
        this.wikiRootConfig = wikiRootConfig == null ? "" : wikiRootConfig.trim();
    }

    /** 上传文件摄取（一期支持 md/txt 纯文本；pdf 等二进制后续接 Tika）。失败留 failed 记录，故不开事务回滚 */
    public KbDocumentEntity ingestUpload(Long spaceId, String fileName, InputStream in, String createBy) {
        KbSpaceEntity space = requireSpace(spaceId);
        byte[] bytes = readAll(in);
        String content = new String(bytes, StandardCharsets.UTF_8);
        if (!StringUtils.hasText(content.strip())) {
            throw new ServiceException("文件内容为空或不是 UTF-8 文本（一期仅支持 md/txt）");
        }
        return doIngest(space, fileName, bytes.length, sha256(bytes), null, content, createBy, "upload", null, null);
    }

    /** Wiki 同步摄取结果：skipped=true 表示同空间同 hash 已存在（增量跳过，未重新 embedding） */
    public record WikiIngestOutcome(KbDocumentEntity doc, boolean skipped) {}

    /** Wiki 同步摄取（内容来自数据库 pw_wiki_page）：hash 增量跳过语义同文件版 */
    public WikiIngestOutcome ingestWikiText(Long spaceId, String relPath, String content, String createBy,
                                              String sourceType, String wikiRootCode) {
        KbSpaceEntity space = requireSpace(spaceId);
        if (!StringUtils.hasText(content)) {
            throw new ServiceException("内容为空");
        }
        String hash = sha256(content.getBytes(StandardCharsets.UTF_8));
        KbDocumentEntity dup = documents.findBySpaceIdAndFileHash(spaceId, hash).orElse(null);
        if (dup != null) {
            return new WikiIngestOutcome(dup, true);
        }
        return new WikiIngestOutcome(
                doIngest(space, relPath, content.getBytes(StandardCharsets.UTF_8).length, hash,
                        null, content, createBy, sourceType, relPath, wikiRootCode),
                false);
    }

    /** Wiki 同步摄取：带来源标记（sourceType=wiki_sync/raw_sync），fileName 即相对路径；同 hash 幂等跳过 */
    public WikiIngestOutcome ingestWikiFile(Long spaceId, String relPath, InputStream in, String createBy,
                                              String sourceType, String wikiRootCode) {
        KbSpaceEntity space = requireSpace(spaceId);
        byte[] bytes = readAll(in);
        String content = new String(bytes, StandardCharsets.UTF_8);
        if (!StringUtils.hasText(content.strip())) {
            throw new ServiceException("文件内容为空或不是 UTF-8 文本（一期仅支持 md/txt）");
        }
        String hash = sha256(bytes);
        // 增量：同空间同 hash 已存在 → 直接跳过（内容没变，不重复 embedding）
        KbDocumentEntity dup = documents.findBySpaceIdAndFileHash(spaceId, hash).orElse(null);
        if (dup != null) {
            return new WikiIngestOutcome(dup, true);
        }
        return new WikiIngestOutcome(
                doIngest(space, relPath, bytes.length, hash, null, content, createBy, sourceType, relPath, wikiRootCode),
                false);
    }

    /** 纯文本直传摄取。失败留 failed 记录，故不开事务回滚 */
    public KbDocumentEntity ingestText(Long spaceId, String fileName, String content, String createBy) {
        KbSpaceEntity space = requireSpace(spaceId);
        if (!StringUtils.hasText(content)) throw new ServiceException("内容不能为空");
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        return doIngest(space, fileName, bytes.length, sha256(bytes), null, content, createBy, "upload", null, null);
    }

    private KbDocumentEntity doIngest(KbSpaceEntity space, String fileName, long size,
                                      String hash, Long ossId, String content, String createBy,
                                      String sourceType, String sourcePath, String wikiRootCode) {
        String safeName = StringUtils.hasText(fileName) ? fileName.trim() : "未命名.txt";
        // 同空间同 hash → 覆盖更新（删旧向量与旧行）
        KbDocumentEntity dup = documents.findBySpaceIdAndFileHash(space.id, hash).orElse(null);
        if (dup != null) {
            vectors.deleteByDocument(dup.id);
            documents.delete(dup);
        }
        // Wiki 同步：同空间同路径旧记录（内容已变）也替换，保证路径唯一、文档列表不堆重复行
        if (StringUtils.hasText(sourcePath)) {
            for (KbDocumentEntity samePath : documents.findBySpaceIdAndFileName(space.id, safeName)) {
                vectors.deleteByDocument(samePath.id);
                documents.delete(samePath);
            }
        }

        KbDocumentEntity doc = new KbDocumentEntity();
        doc.spaceId = space.id;
        doc.ossId = ossId;
        doc.fileName = safeName;
        doc.fileType = safeName.contains(".") ? safeName.substring(safeName.lastIndexOf('.') + 1).toLowerCase() : "txt";
        doc.fileSize = size;
        doc.fileHash = hash;
        doc.ingestStatus = "processing";
        doc.sourceType = StringUtils.hasText(sourceType) ? sourceType : "upload";
        doc.sourcePath = sourcePath;
        doc.wikiRootCode = StringUtils.hasText(wikiRootCode) ? wikiRootCode : null;
        doc.createBy = createBy;
        doc.createTime = Instant.now();
        documents.save(doc);

        try {
            List<String> chunks = KbChunker.chunk(content, space.chunkSize, space.chunkOverlap);
            if (chunks.isEmpty()) throw new ServiceException("分块结果为空");
            vectors.add(space.id, doc.id, safeName, chunks);
            doc.chunkCount = chunks.size();
            doc.ingestStatus = "completed";
            doc.errorMsg = null;
        } catch (ServiceException e) {
            doc.ingestStatus = "failed";
            doc.errorMsg = abbreviate(e.getMessage());
            documents.save(doc);
            throw e;
        } catch (Exception e) {
            doc.ingestStatus = "failed";
            doc.errorMsg = abbreviate(e.getMessage());
            documents.save(doc);
            throw new ServiceException("摄取失败：" + abbreviate(e.getMessage()));
        }
        documents.save(doc);
        return doc;
    }

    @Transactional
    public void deleteDocuments(List<Long> ids) {
        for (Long id : ids) vectors.deleteByDocument(id);
        documents.deleteAllById(ids);
    }

    /**
     * 重新分块并向量化（失败重试 / 空间重建索引）。
     * 正文来源优先序：① vector_store 已有切片 ② Wiki 根目录下与 fileName 同相对路径的文件。
     */
    public KbDocumentEntity rebuildDocument(Long id) {
        KbDocumentEntity doc = documents.findById(id).orElseThrow(() -> new ServiceException("文档不存在"));
        KbSpaceEntity space = requireSpace(doc.spaceId);
        String content = loadContentForRebuild(doc);
        if (!StringUtils.hasText(content)) {
            doc.ingestStatus = "failed";
            doc.errorMsg = "无可用原文：向量库无切片，且 Wiki 目录找不到「" + doc.fileName
                    + "」。请把 md 放回 03-LLM-wiki 对应路径后重试，或删除后重新同步。";
            doc.updateTime = Instant.now();
            documents.save(doc);
            return doc;
        }
        doc.ingestStatus = "processing";
        doc.errorMsg = null;
        doc.updateTime = Instant.now();
        documents.save(doc);
        try {
            List<String> chunks = KbChunker.chunk(content, space.chunkSize, space.chunkOverlap);
            if (chunks.isEmpty()) throw new ServiceException("分块结果为空");
            vectors.deleteByDocument(doc.id);
            vectors.add(space.id, doc.id, doc.fileName, chunks);
            doc.chunkCount = chunks.size();
            doc.fileSize = (long) content.getBytes(StandardCharsets.UTF_8).length;
            doc.fileHash = sha256(content.getBytes(StandardCharsets.UTF_8));
            doc.ingestStatus = "completed";
            doc.errorMsg = null;
        } catch (Exception e) {
            doc.ingestStatus = "failed";
            doc.errorMsg = abbreviate(e.getMessage());
            log.warn("rebuildDocument #{} 失败: {}", id, e.getMessage());
        }
        doc.updateTime = Instant.now();
        return documents.save(doc);
    }

    /** 批量重试某空间失败文档；返回统计 */
    public Map<String, Object> rebuildFailedInSpace(Long spaceId) {
        requireSpace(spaceId);
        List<KbDocumentEntity> failed = documents.search(spaceId, null, "failed",
                org.springframework.data.domain.PageRequest.of(0, 500)).getContent();
        int ok = 0, stillFail = 0;
        List<String> errors = new ArrayList<>();
        for (KbDocumentEntity d : failed) {
            KbDocumentEntity r = rebuildDocument(d.id);
            if ("completed".equals(r.ingestStatus)) ok++;
            else {
                stillFail++;
                if (errors.size() < 15) {
                    errors.add(r.fileName + ": " + (r.errorMsg == null ? "失败" : r.errorMsg));
                }
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("spaceId", spaceId);
        out.put("tried", failed.size());
        out.put("completed", ok);
        out.put("failed", stillFail);
        out.put("errors", errors);
        return out;
    }

    private String loadContentForRebuild(KbDocumentEntity doc) {
        List<String> parts = jdbc.queryForList(
                "SELECT content FROM vector_store WHERE metadata->>'kb_document_id' = ? ORDER BY COALESCE(CAST(metadata->>'chunk_no' AS int), 0)",
                String.class, String.valueOf(doc.id));
        if (!parts.isEmpty()) {
            return String.join("\n\n", parts);
        }
        return readWikiFile(doc.fileName);
    }

    /** 从 workbench.wiki-root 读相对路径文件；越界或不存在返回 null */
    private String readWikiFile(String relative) {
        return readWikiFile(relative, null);
    }

    /** rootPathOverride 非空时用该根；否则回落 env wiki-root */
    public String readWikiFile(String relative, String rootPathOverride) {
        if (!StringUtils.hasText(relative)) return null;
        try {
            String rootStr = StringUtils.hasText(rootPathOverride) ? rootPathOverride : wikiRootConfig;
            if (!StringUtils.hasText(rootStr)) return null;
            if (rootStr.startsWith("~")) {
                rootStr = System.getProperty("user.home") + rootStr.substring(1);
            }
            Path root = Path.of(rootStr).normalize();
            if (!Files.isDirectory(root)) return null;
            String rel = relative.trim().replace('\\', '/');
            while (rel.startsWith("/")) rel = rel.substring(1);
            Path file = root.resolve(rel).normalize();
            if (!file.startsWith(root) || !Files.isRegularFile(file)) return null;
            return Files.readString(file, StandardCharsets.UTF_8);
        } catch (Exception e) {
            log.warn("readWikiFile({}) 失败: {}", relative, e.getMessage());
            return null;
        }
    }

    /** 按空间混合检索（黄金评测用） */
    public java.util.List<org.springframework.ai.document.Document> searchWiki(Long spaceId, String query, int topK) {
        return vectors.hybridSearch(query, topK, java.util.List.of(spaceId));
    }

    public KbSpaceEntity requireSpace(Long id) {
        return spaces.findById(id).orElseThrow(() -> new ServiceException("空间不存在"));
    }

    private static byte[] readAll(InputStream in) {
        try (in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } catch (Exception e) {
            throw new ServiceException("读取上传内容失败：" + e.getMessage());
        }
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new ServiceException("计算哈希失败");
        }
    }

    private static String abbreviate(String s) {
        if (s == null) return "";
        return s.length() > 480 ? s.substring(0, 480) : s;
    }
}
