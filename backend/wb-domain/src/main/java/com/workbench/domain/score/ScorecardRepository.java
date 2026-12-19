package com.workbench.domain.score;

import java.util.List;
import java.util.Optional;

public interface ScorecardRepository {

    Scorecard save(Scorecard card);

    Optional<Scorecard> findById(Long id);

    List<Scorecard> list();

    void delete(Long id);
}
