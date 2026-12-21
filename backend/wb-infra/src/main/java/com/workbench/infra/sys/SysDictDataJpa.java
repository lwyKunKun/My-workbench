package com.workbench.infra.sys;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface SysDictDataJpa extends JpaRepository<SysDictDataEntity, Long> {
  List<SysDictDataEntity> findByDictTypeOrderBySortAscIdAsc(String dictType);
  void deleteByDictType(String dictType);
}
