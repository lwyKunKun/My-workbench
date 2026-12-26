package com.workbench.infra.m4;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface FlashNoteJpa extends JpaRepository<FlashNoteEntity, Long> {

    @Query("""
        select f from FlashNoteEntity f
        where (:noteType is null or :noteType = '' or f.noteType = :noteType)
          and (:keyword is null or :keyword = ''
               or lower(f.content) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(f.tags) like lower(concat('%', cast(:keyword as string), '%'))
               or (f.title is not null and lower(f.title) like lower(concat('%', cast(:keyword as string), '%'))))
          and (:pinned is null or :pinned = '' or f.pinned = :pinned)
          and (:tag is null or :tag = '' or f.tags like concat('%', cast(:tag as string), '%'))
        order by f.pinned desc, f.createTime desc, f.id desc
        """)
    Page<FlashNoteEntity> search(@Param("noteType") String noteType,
                                 @Param("keyword") String keyword,
                                 @Param("pinned") String pinned,
                                 @Param("tag") String tag,
                                 Pageable pageable);

    List<FlashNoteEntity> findByIdIn(List<Long> ids);

    /** 全量标签汇总（应用侧按逗号拆分统计） */
    @Query("select f.tags from FlashNoteEntity f where f.tags is not null and f.tags <> ''")
    List<String> allTags();
}
