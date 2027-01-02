package com.workbench.api.kb;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbDocumentEntity;
import com.workbench.infra.kb.KbDocumentJpa;
import org.springframework.data.domain.Page;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** 知识库文档（对齐 personal-work /kb/document：上传摄取/分页/删除）。 */
@RestController
@RequestMapping("/kb/document")
public class KbDocumentController {

    private final KbDocumentJpa documents;
    private final KbIngestService ingest;
    private final KbVectorService vectors;
    private final JdbcTemplate jdbc;

    public KbDocumentController(KbDocumentJpa documents, KbIngestService ingest, KbVectorService vectors, JdbcTemplate jdbc) {
        this.documents = documents;
        this.ingest = ingest;
        this.vectors = vectors;
        this.jdbc = jdbc;
    }

    @GetMapping("/list")
    public TableDataInfo<KbDocumentEntity> list(
            @RequestParam(required = false) Long spaceId,
            @RequestParam(required = false) String fileName,
            @RequestParam(required = false) String ingestStatus,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtilsKb.login();
        Page<KbDocumentEntity> page = documents.search(spaceId, n(fileName), n(ingestStatus),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    /** 上传并摄取（md/txt 等 UTF-8 文本），返回 ACCEPTED / DUPLICATE / NAME_CONFLICT 结果协议 */
    @Log(title = "知识库文档", businessType = "INSERT")
    @PostMapping("/upload")
    public R<Map<String, Object>> upload(@RequestParam Long spaceId,
                                         @RequestParam("file") MultipartFile file,
                                         @RequestParam(required = false, defaultValue = "false") boolean overwrite,
                                         @RequestParam(required = false, defaultValue = "false") boolean force) {
        String by = SecurityUtilsKb.username();
        if (file == null || file.isEmpty()) throw new ServiceException("文件不能为空");
        try {
            byte[] bytes = file.getBytes();
            String name = file.getOriginalFilename() == null ? "未命名.txt" : file.getOriginalFilename();
            String hash = sha256(bytes);
            var sameHash = documents.findBySpaceIdAndFileHash(spaceId, hash);
            if (sameHash.isPresent() && !overwrite && !force) {
                Map<String, Object> dup = new java.util.LinkedHashMap<>();
                dup.put("result", "DUPLICATE");
                dup.put("documentId", sameHash.get().id);
                dup.put("message", "相同内容的文档「" + sameHash.get().fileName + "」已存在");
                return R.ok(dup);
            }
            var sameName = documents.findBySpaceIdAndFileName(spaceId, name).stream()
                    .filter(d -> !hash.equals(d.fileHash)).findFirst();
            if (sameName.isPresent() && !overwrite && !force) {
                Map<String, Object> conflict = new java.util.LinkedHashMap<>();
                conflict.put("result", "NAME_CONFLICT");
                conflict.put("documentId", sameName.get().id);
                conflict.put("message", "同名文档「" + name + "」已存在（内容不同）");
                return R.ok(conflict);
            }
            if (overwrite || force) {
                for (KbDocumentEntity old : documents.findBySpaceIdAndFileName(spaceId, name)) {
                    ingest.deleteDocuments(List.of(old.id));
                }
            }
            KbDocumentEntity saved = ingest.ingestUpload(spaceId, name, new java.io.ByteArrayInputStream(bytes), by);
            Map<String, Object> ok = new java.util.LinkedHashMap<>();
            ok.put("result", "ACCEPTED");
            ok.put("documentId", saved.id);
            ok.put("message", "已摄取完成（" + saved.chunkCount + " 个切片）");
            return R.ok(ok);
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("上传失败：" + e.getMessage());
        }
    }

    @GetMapping("/queue-status")
    public R<Map<String, Object>> queueStatus() {
        SecurityUtilsKb.login();
        Map<String, Long> counts = new java.util.HashMap<>();
        jdbc.query("SELECT ingest_status, COUNT(*) FROM kb_document GROUP BY ingest_status",
                rs -> { counts.put(rs.getString(1), rs.getLong(2)); });
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("pending", counts.getOrDefault("pending", 0L));
        m.put("processing", counts.getOrDefault("processing", 0L));
        m.put("completed", counts.getOrDefault("completed", 0L));
        m.put("failed", counts.getOrDefault("failed", 0L));
        m.put("running", counts.getOrDefault("processing", 0L));
        return R.ok(m);
    }

    @GetMapping("/{id:\\d+}")
    public R<KbDocumentEntity> detail(@PathVariable Long id) {
        SecurityUtilsKb.login();
        return R.ok(documents.findById(id).orElseThrow(() -> new ServiceException("文档不存在")));
    }

    @Log(title = "知识库文档重试", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/retry")
    public R<KbDocumentEntity> retry(@PathVariable Long id) {
        SecurityUtilsKb.login();
        return R.ok(ingest.rebuildDocument(id));
    }

    /** 批量重试某空间全部 failed 文档（可从 Wiki 磁盘回读正文） */
    @Log(title = "知识库文档批量重试", businessType = "UPDATE")
    @PostMapping("/retry-failed")
    public R<Map<String, Object>> retryFailed(@RequestParam Long spaceId) {
        SecurityUtilsKb.login();
        return R.ok(ingest.rebuildFailedInSpace(spaceId));
    }

    @GetMapping("/{id:\\d+}/chunks")
    public R<List<Map<String, Object>>> chunks(@PathVariable Long id) {
        SecurityUtilsKb.login();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT CAST(id AS text) AS id, content, metadata->>'chunk_no' AS chunk_no, metadata->>'file_name' AS file_name "
                        + "FROM vector_store WHERE metadata->>'kb_document_id' = ? "
                        + "ORDER BY COALESCE(CAST(metadata->>'chunk_no' AS int), 0)",
                String.valueOf(id));
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", String.valueOf(r.get("id")));
            m.put("chunkNo", String.valueOf(r.getOrDefault("chunk_no", "")));
            m.put("sectionPath", "");
            m.put("documentTitle", String.valueOf(r.getOrDefault("file_name", "")));
            m.put("content", String.valueOf(r.getOrDefault("content", "")));
            out.add(m);
        }
        return R.ok(out);
    }

    private static String sha256(byte[] bytes) {
        try {
            return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new ServiceException("计算哈希失败");
        }
    }

    /** 纯文本直传摄取 */
    @Log(title = "知识库文档", businessType = "INSERT")
    @PostMapping("/text")
    public R<KbDocumentEntity> uploadText(@RequestBody Map<String, Object> body) {
        String by = SecurityUtilsKb.username();
        Long spaceId = toLong(body.get("spaceId"));
        String fileName = (String) body.getOrDefault("fileName", "未命名.txt");
        String content = (String) body.get("content");
        if (spaceId == null) throw new ServiceException("spaceId 必填");
        return R.ok(ingest.ingestText(spaceId, fileName, content, by));
    }

    @Log(title = "知识库文档", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtilsKb.login();
        List<Long> idList = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toList();
        ingest.deleteDocuments(idList);
        return R.ok();
    }

    /** 存量向量补写 tokens 元数据（混合检索关键词分支用）；一次性维护动作 */
    @Log(title = "知识库", businessType = "UPDATE")
    @PostMapping("/kb/reindex-tokens")
    public R<Integer> reindexTokens() {
        SecurityUtilsKb.login();
        return R.ok(vectors.reindexTokens());
    }

    private static Long toLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number num) return num.longValue();
        try { return Long.parseLong(String.valueOf(o)); } catch (Exception e) { return null; }
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
