package com.workbench.api.kb;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbDocumentEntity;
import com.workbench.infra.kb.KbDocumentJpa;
import org.springframework.data.domain.Page;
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

    public KbDocumentController(KbDocumentJpa documents, KbIngestService ingest, KbVectorService vectors) {
        this.documents = documents;
        this.ingest = ingest;
        this.vectors = vectors;
    }

    @GetMapping("/list")
    public TableDataInfo<KbDocumentEntity> list(
            @RequestParam Long spaceId,
            @RequestParam(required = false) String fileName,
            @RequestParam(required = false) String ingestStatus,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtilsKb.login();
        Page<KbDocumentEntity> page = documents.search(spaceId, n(fileName), n(ingestStatus),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    /** 上传并摄取（一期 md/txt 纯文本） */
    @Log(title = "知识库文档", businessType = "INSERT")
    @PostMapping("/upload")
    public R<KbDocumentEntity> upload(@RequestParam Long spaceId,
                                      @RequestParam("file") MultipartFile file) {
        String by = SecurityUtilsKb.username();
        if (file == null || file.isEmpty()) throw new ServiceException("文件不能为空");
        try {
            return R.ok(ingest.ingestUpload(spaceId, file.getOriginalFilename(), file.getInputStream(), by));
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("上传失败：" + e.getMessage());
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
