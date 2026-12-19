package com.workbench.application.score;

import com.workbench.domain.score.Scorecard;
import com.workbench.domain.score.ScorecardRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.NoSuchElementException;

/** 评分卡用例（偏好标准场景的打分卡）。 */
@Service
public class ScorecardsService {

    private final ScorecardRepository cards;

    public ScorecardsService(ScorecardRepository cards) {
        this.cards = cards;
    }

    public List<Scorecard> list() {
        return cards.list();
    }

    public Scorecard create(String name) {
        return cards.save(new Scorecard(null, name, "{}", "[]", "{}",
                java.time.Instant.now(), java.time.Instant.now()));
    }

    public Scorecard update(Long id, String name, String hardJson, String redJson, String bonusJson) {
        Scorecard c = cards.findById(id)
                .orElseThrow(() -> new NoSuchElementException("评分卡不存在: " + id));
        return cards.save(new Scorecard(id,
                name == null ? c.name() : name,
                hardJson == null ? c.hardJson() : hardJson,
                redJson == null ? c.redJson() : redJson,
                bonusJson == null ? c.bonusJson() : bonusJson,
                c.createdAt(), java.time.Instant.now()));
    }

    public void delete(Long id) {
        cards.delete(id);
    }
}
