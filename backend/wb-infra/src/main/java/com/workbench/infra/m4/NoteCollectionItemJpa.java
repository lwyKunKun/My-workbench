package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NoteCollectionItemJpa extends JpaRepository<NoteCollectionItemEntity, Long> {
    List<NoteCollectionItemEntity> findByCollectionIdOrderBySortOrderAscIdAsc(Long collectionId);

    void deleteByCollectionIdAndNoteId(Long collectionId, Long noteId);

    void deleteByNoteId(Long noteId);
}
