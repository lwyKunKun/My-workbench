package com.workbench.infra.sys;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface SysDictTypeJpa extends JpaRepository<SysDictTypeEntity, Long> {
  Optional<SysDictTypeEntity> findByDictType(String dictType);
  boolean existsByDictType(String dictType);
  List<SysDictTypeEntity> findAllByOrderBySortAscIdAsc();
}
