package com.workbench.infra.life;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface PropertyFeeDirJpa extends JpaRepository<PropertyFeeDirEntity, Integer> {
  List<PropertyFeeDirEntity> findAllByOrderByDirPathAsc();
  Optional<PropertyFeeDirEntity> findByDirPath(String dirPath);
}
