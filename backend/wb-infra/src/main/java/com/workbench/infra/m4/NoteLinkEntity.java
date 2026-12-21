package com.workbench.infra.m4;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "pw_note_link")
public class NoteLinkEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(name = "source_note_id", nullable = false)
    public Long sourceNoteId;
    @Column(name = "target_note_id", nullable = false)
    public Long targetNoteId;
    @Column(name = "create_time", nullable = false)
    public Instant createTime;
}
