package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NoteCollectionJpa extends JpaRepository<NoteCollectionEntity, Long> {
    List<NoteCollectionEntity> findByDeletedOrderBySortOrderAscIdAsc(String deleted);
}
