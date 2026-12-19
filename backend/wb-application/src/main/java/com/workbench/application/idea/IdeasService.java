package com.workbench.application.idea;

import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.IdeaRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.NoSuchElementException;

/** 想法库：随手记、列表、改状态、删。 */
@Service
public class IdeasService {

    private final IdeaRepository ideas;

    public IdeasService(IdeaRepository ideas) {
        this.ideas = ideas;
    }

    public Idea add(Long userId, String text, String tags) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("想法内容不能为空");
        }
        return ideas.save(Idea.newIdea(userId, text.trim(), tags));
    }

    public Idea setStatus(Long id, String status, Long callerId, boolean admin) {
        Idea idea = owned(id, callerId, admin);
        return ideas.save(new Idea(idea.id(), idea.userId(), idea.text(), idea.tags(), status,
                idea.createdAt(), java.time.Instant.now()));
    }

    public void delete(Long id, Long callerId, boolean admin) {
        owned(id, callerId, admin);
        ideas.delete(id);
    }

    /** 归属校验：user 只能动自己的想法，admin 不限。 */
    private Idea owned(Long id, Long callerId, boolean admin) {
        Idea idea = ideas.findById(id)
                .orElseThrow(() -> new NoSuchElementException("想法不存在: " + id));
        if (!admin && idea.userId() != null && !idea.userId().equals(callerId)) {
            throw new IllegalStateException("这不是你的想法");
        }
        return idea;
    }

    public List<Idea> list(String status, Long userId, int limit) {
        return ideas.list(status, userId, limit);
    }
}
