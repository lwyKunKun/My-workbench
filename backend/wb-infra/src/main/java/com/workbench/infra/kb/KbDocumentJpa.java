package com.workbench.infra.kb;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface KbDocumentJpa extends JpaRepository<KbDocumentEntity, Long> {

    @Query("""
        select d from KbDocumentEntity d
        where (:spaceId is null or d.spaceId = :spaceId)
          and (:fileName is null or :fileName = ''
               or lower(d.fileName) like lower(concat('%', cast(:fileName as string), '%')))
          and (:ingestStatus is null or :ingestStatus = '' or d.ingestStatus = :ingestStatus)
        order by d.id desc
        """)
    Page<KbDocumentEntity> search(@Param("spaceId") Long spaceId,
                                  @Param("fileName") String fileName,
                                  @Param("ingestStatus") String ingestStatus,
                                  Pageable pageable);

    Optional<KbDocumentEntity> findBySpaceIdAndFileHash(Long spaceId, String fileHash);

    List<KbDocumentEntity> findBySpaceIdOrderByIdAsc(Long spaceId);

    List<KbDocumentEntity> findBySpaceIdAndFileName(Long spaceId, String fileName);

    List<KbDocumentEntity> findBySpaceIdAndSourceType(Long spaceId, String sourceType);

    long countBySpaceIdAndIngestStatus(Long spaceId, String ingestStatus);

    @org.springframework.data.jpa.repository.Query(
            "select coalesce(sum(d.chunkCount), 0) from KbDocumentEntity d where d.spaceId = :spaceId")
    long sumChunkCountBySpaceId(@org.springframework.data.repository.query.Param("spaceId") Long spaceId);

    List<KbDocumentEntity> findByIdIn(List<Long> ids);
}
