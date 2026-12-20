package com.workbench.domain.idea;

import java.util.List;
import java.util.Optional;

public interface IdeaRepository {

    Idea save(Idea idea);

    Optional<Idea> findById(Long id);

    List<Idea> filter(String status, String q, Long userId);

    void delete(Long id);
}
