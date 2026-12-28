package com.workbench.infra.life;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface BookJpa extends JpaRepository<BookEntity, Integer> {
  List<BookEntity> findAllByOrderByUpdateTimeDescIdDesc();
  Optional<BookEntity> findBySourcePath(String sourcePath);
  boolean existsBySourcePath(String sourcePath);
}
