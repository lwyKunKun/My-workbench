package com.workbench.api.kb;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbDocumentEntity;
import com.workbench.infra.kb.KbDocumentJpa;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;

/** 知识库摄取：分块 → embedding → vector_store；同空间同 hash 覆盖更新。 */
@Service
public class KbIngestService {

    private final KbSpaceJpa spaces;
    private final KbDocumentJpa documents;
    private final KbVectorService vectors;

    public KbIngestService(KbSpaceJpa spaces, KbDocumentJpa documents, KbVectorService vectors) {
        this.spaces = spaces;
        this.documents = documents;
        this.vectors = vectors;
    }

    /** 上传文件摄取（一期支持 md/txt 纯文本；pdf 等二进制后续接 Tika）。失败留 failed 记录，故不开事务回滚 */
    public KbDocumentEntity ingestUpload(Long spaceId, String fileName, InputStream in, String createBy) {
        KbSpaceEntity space = requireSpace(spaceId);
        byte[] bytes = readAll(in);
        String content = new String(bytes, StandardCharsets.UTF_8);
        if (!StringUtils.hasText(content.strip())) {
            throw new ServiceException("文件内容为空或不是 UTF-8 文本（一期仅支持 md/txt）");
        }
        return doIngest(space, fileName, bytes.length, sha256(bytes), null, content, createBy);
    }

    /** 纯文本直传摄取。失败留 failed 记录，故不开事务回滚 */
    public KbDocumentEntity ingestText(Long spaceId, String fileName, String content, String createBy) {
        KbSpaceEntity space = requireSpace(spaceId);
        if (!StringUtils.hasText(content)) throw new ServiceException("内容不能为空");
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        return doIngest(space, fileName, bytes.length, sha256(bytes), null, content, createBy);
    }

    private KbDocumentEntity doIngest(KbSpaceEntity space, String fileName, long size,
                                      String hash, Long ossId, String content, String createBy) {
        String safeName = StringUtils.hasText(fileName) ? fileName.trim() : "未命名.txt";
        // 同空间同 hash → 覆盖更新（删旧向量与旧行）
        KbDocumentEntity dup = documents.findBySpaceIdAndFileHash(space.id, hash).orElse(null);
        if (dup != null) {
            vectors.deleteByDocument(dup.id);
            documents.delete(dup);
        }

        KbDocumentEntity doc = new KbDocumentEntity();
        doc.spaceId = space.id;
        doc.ossId = ossId;
        doc.fileName = safeName;
        doc.fileType = safeName.contains(".") ? safeName.substring(safeName.lastIndexOf('.') + 1).toLowerCase() : "txt";
        doc.fileSize = size;
        doc.fileHash = hash;
        doc.ingestStatus = "processing";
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
