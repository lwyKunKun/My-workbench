package com.workbench.api.kb;

import com.workbench.common.annotation.Log;
import com.workbench.common.constant.Constants;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import com.workbench.infra.kb.KbDocumentJpa;
import com.workbench.infra.kb.KbDocumentEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

/** 知识库空间管理（对齐 personal-work /kb/space）。 */
@RestController
@RequestMapping("/kb/space")
public class KbSpaceController {

    private final KbSpaceJpa spaces;
    private final KbIngestService ingest;
    private final KbDocumentJpa documents;

    public KbSpaceController(KbSpaceJpa spaces, KbIngestService ingest, KbDocumentJpa documents) {
        this.spaces = spaces;
        this.ingest = ingest;
        this.documents = documents;
    }

    @GetMapping("/list")
    public R<List<KbSpaceEntity>> list(@RequestParam(required = false) String status) {
        SecurityUtilsKb.login();
        List<KbSpaceEntity> all = spaces.findAllByOrderByIdAsc();
        if (status != null && !status.isBlank()) {
            return R.ok(all.stream().filter(s -> status.equals(s.status)).toList());
        }
        return R.ok(all);
    }

    @Log(title = "知识库重建索引", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/rebuild")
    public R<Void> rebuild(@PathVariable Long id) {
        SecurityUtilsKb.login();
        ingest.requireSpace(id);
        for (KbDocumentEntity d : documents.findBySpaceIdOrderByIdAsc(id)) {
            try { ingest.rebuildDocument(d.id); } catch (Exception ignored) {}
        }
        return R.ok();
    }

    @GetMapping("/{id:\\d+}")
    public R<KbSpaceEntity> get(@PathVariable Long id) {
        SecurityUtilsKb.login();
        return R.ok(spaces.findById(id).orElseThrow(() -> new ServiceException("空间不存在")));
    }

    @Log(title = "知识库空间", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody KbSpaceEntity body) {
        SecurityUtilsKb.login();
        if (body == null || !org.springframework.util.StringUtils.hasText(body.name)) {
            throw new ServiceException("空间名称必填");
        }
        body.name = body.name.trim();
        if (body.embeddingModel == null || body.embeddingModel.isBlank()) body.embeddingModel = "text-embedding-v4";
        if (body.dimension == null) body.dimension = 1024;
        if (body.chunkSize == null) body.chunkSize = 800;
        if (body.chunkOverlap == null) body.chunkOverlap = 100;
        if (body.topK == null) body.topK = 5;
        if (body.status == null || body.status.isBlank()) body.status = Constants.NORMAL;
        body.createTime = Instant.now();
        try { body.createBy = SecurityUtilsKb.username(); } catch (Exception ignored) {}
        spaces.save(body);
        return R.ok();
    }

    @Log(title = "知识库空间", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody KbSpaceEntity body) {
        SecurityUtilsKb.login();
        if (body == null || body.id == null) throw new ServiceException("id 必填");
        KbSpaceEntity db = spaces.findById(body.id).orElseThrow(() -> new ServiceException("空间不存在"));
        if (org.springframework.util.StringUtils.hasText(body.name)) db.name = body.name.trim();
        db.description = body.description;
        if (body.chunkSize != null) db.chunkSize = body.chunkSize;
        if (body.chunkOverlap != null) db.chunkOverlap = body.chunkOverlap;
        if (body.topK != null) db.topK = body.topK;
        if (org.springframework.util.StringUtils.hasText(body.status)) db.status = body.status;
        if (org.springframework.util.StringUtils.hasText(body.remark)) db.remark = body.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtilsKb.username(); } catch (Exception ignored) {}
        spaces.save(db);
        return R.ok();
    }

    @Log(title = "知识库空间", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtilsKb.login();
        for (String s : ids.split(",")) {
            if (s.isBlank()) continue;
            Long id = Long.valueOf(s.trim());
            spaces.deleteById(id);
            // 空间删除暂不级联清向量（文档删除时各自清理；空间下文档应先删）——对齐 personal-work internal 保护可后补
        }
        return R.ok();
    }
}
