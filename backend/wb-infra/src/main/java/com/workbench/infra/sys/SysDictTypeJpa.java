package com.workbench.infra.sys;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
public interface SysDictTypeJpa extends JpaRepository<SysDictTypeEntity, Long> {
  Optional<SysDictTypeEntity> findByDictType(String dictType);
  boolean existsByDictType(String dictType);
  List<SysDictTypeEntity> findAllByOrderBySortAscIdAsc();

  @Query("""
      select t from SysDictTypeEntity t
      where (:dictName is null or :dictName = '' or t.dictName like concat('%', cast(:dictName as string), '%'))
        and (:status is null or :status = '' or t.status = :status)
      order by t.sort asc, t.id asc
      """)
  Page<SysDictTypeEntity> search(@Param("dictName") String dictName,
                                 @Param("status") String status,
                                 Pageable pageable);
}
