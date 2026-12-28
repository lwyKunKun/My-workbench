package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysOssJpa extends JpaRepository<SysOssEntity, Long> {
  /** 目录是否非空（物业费空文件夹删除校验用） */
  long countByFileNameStartingWith(String prefix);

  @Query("""
    select o from SysOssEntity o
    where (:name is null or :name = '' or lower(o.originalName) like lower(concat('%', cast(:name as string), '%')))
      and (:suffix is null or :suffix = '' or lower(o.fileSuffix) = lower(cast(:suffix as string)))
      and (:storage is null or :storage = '' or o.storageName = cast(:storage as string))
      and (:prefix is null or :prefix = '' or o.fileName like concat(cast(:prefix as string), '%'))
    order by o.ossId desc
    """)
  Page<SysOssEntity> search(@Param("name") String name,
                            @Param("suffix") String suffix,
                            @Param("storage") String storage,
                            @Param("prefix") String prefix,
                            Pageable pageable);
}
