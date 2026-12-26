package com.workbench.infra.m4;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NoteLinkJpa extends JpaRepository<NoteLinkEntity, Long> {
    List<NoteLinkEntity> findBySourceNoteId(Long sourceNoteId);

    List<NoteLinkEntity> findByTargetNoteId(Long targetNoteId);

    void deleteBySourceNoteId(Long sourceNoteId);

    void deleteByTargetNoteId(Long targetNoteId);
}
