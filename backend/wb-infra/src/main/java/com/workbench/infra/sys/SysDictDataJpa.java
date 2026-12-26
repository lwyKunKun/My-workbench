package com.workbench.infra.sys;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SysDictDataJpa extends JpaRepository<SysDictDataEntity, Long> {
  @Query("select d from SysDictDataEntity d where (:dictType is null or :dictType = '' or d.dictType = :dictType) order by d.sort asc, d.id asc")
  Page<SysDictDataEntity> search(@Param("dictType") String dictType, Pageable pageable);
  List<SysDictDataEntity> findByDictTypeOrderBySortAscIdAsc(String dictType);
  void deleteByDictType(String dictType);
}
