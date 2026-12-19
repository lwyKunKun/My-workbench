package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.idea.IdeasService;
import com.workbench.domain.idea.Idea;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** 想法库 API（个人数据：user 只看/动自己的，admin 全部）。 */
@RestController
public class IdeasController {

    private final IdeasService ideas;

    public IdeasController(IdeasService ideas) {
        this.ideas = ideas;
    }

    @GetMapping("/api/ideas")
    public List<Idea> list(@RequestParam(required = false) String status,
                           @RequestParam(defaultValue = "200") int limit,
                           Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.list(status, c.isAdmin() ? null : c.userId(), limit);
    }

    @PostMapping("/api/ideas")
    public Idea add(@RequestBody Map<String, String> body, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.add(c.userId(), body.getOrDefault("text", ""), body.get("tags"));
    }

    @PostMapping("/api/ideas/{id}/status")
    public Idea setStatus(@PathVariable Long id, @RequestBody Map<String, String> body,
                          Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.setStatus(id, body.getOrDefault("status", "open"), c.userId(), c.isAdmin());
    }

    @DeleteMapping("/api/ideas/{id}")
    public Map<String, Object> delete(@PathVariable Long id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        ideas.delete(id, c.userId(), c.isAdmin());
        return Map.of("deleted", id);
    }
}
