package com.workbench.domain.idea;

import java.util.List;
import java.util.Optional;

public interface IdeaRepository {

    Idea save(Idea idea);

    Optional<Idea> findById(Long id);

    /** 筛选列表（不分页，调用方切片）；q 搜 text/tags/advice。 */
    List<Idea> filter(String status, String q, Long userId);

    void delete(Long id);
}
