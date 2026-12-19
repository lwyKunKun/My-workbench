package com.workbench.domain.idea;

import java.util.List;
import java.util.Optional;

public interface IdeaRepository {

    Idea save(Idea idea);

    Optional<Idea> findById(Long id);

    /** userId 非 null：只看该用户的；null：全部（admin）。 */
    List<Idea> list(String status, Long userId, int limit);

    void delete(Long id);
}
