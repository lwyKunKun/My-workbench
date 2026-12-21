package com.workbench.infra.sys;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;
public interface SysStorageConfigJpa extends JpaRepository<SysStorageConfigEntity, Long> {
  Optional<SysStorageConfigEntity> findByStorageName(String storageName);
  Optional<SysStorageConfigEntity> findFirstByIsActiveTrue();
  boolean existsByStorageName(String storageName);
  List<SysStorageConfigEntity> findAllByOrderByStorageIdAsc();
  @Modifying @Query("update SysStorageConfigEntity s set s.isActive = false where s.isActive = true")
  int clearActive();
}
