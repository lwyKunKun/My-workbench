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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 想法库 API（个人数据：user 只看/动自己的，admin 全部）。 */
@RestController
public class IdeasController {

    private final IdeasService ideas;

    public IdeasController(IdeasService ideas) {
        this.ideas = ideas;
    }

    /** 分页列表：q / status / page / size。 */
    @GetMapping("/api/ideas")
    public Map<String, Object> list(@RequestParam(required = false) String status,
                                    @RequestParam(required = false) String q,
                                    @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "10") int size,
                                    Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        IdeasService.Page p = ideas.list(status, q, c.isAdmin() ? null : c.userId(), page, size);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("rows", p.rows());
        m.put("total", p.total());
        m.put("page", p.page());
        m.put("size", p.size());
        m.put("pages", p.pages());
        return m;
    }

    @PostMapping("/api/ideas")
    public Idea add(@RequestBody Map<String, String> body, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.add(c.userId(), body.getOrDefault("text", ""), body.get("tags"));
    }

    /** 修改正文/标签/状态/建议（字段缺省=不改）。 */
    @PutMapping("/api/ideas/{id}")
    public Idea update(@PathVariable Long id, @RequestBody Map<String, String> body,
                       Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.update(id, body.get("text"), body.get("tags"), body.get("status"),
                body.get("advice"), c.userId(), c.isAdmin());
    }

    @PostMapping("/api/ideas/{id}/status")
    public Idea setStatus(@PathVariable Long id, @RequestBody Map<String, String> body,
                          Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.setStatus(id, body.getOrDefault("status", Idea.ST_NEW), c.userId(), c.isAdmin());
    }

    @PostMapping("/api/ideas/{id}/advice")
    public Idea setAdvice(@PathVariable Long id, @RequestBody Map<String, String> body,
                          Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.setAdvice(id, body.getOrDefault("advice", ""), c.userId(), c.isAdmin());
    }

    /** 记一轮接着聊（user=主人，ai=回复要点）。 */
    @PostMapping("/api/ideas/{id}/round")
    public Idea appendRound(@PathVariable Long id, @RequestBody Map<String, String> body,
                            Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return ideas.appendRound(id, body.get("user"), body.get("ai"), c.userId(), c.isAdmin());
    }

    @DeleteMapping("/api/ideas/{id}")
    public Map<String, Object> delete(@PathVariable Long id, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        ideas.delete(id, c.userId(), c.isAdmin());
        return Map.of("deleted", id);
    }

    /** 导出当前筛选为 MD，落盘 ideas/想法库导出.md，并返回 markdown 正文。 */
    @PostMapping("/api/ideas/export")
    public Map<String, Object> export(@RequestBody(required = false) Map<String, String> body,
                                      Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        Map<String, String> b = body == null ? Map.of() : body;
        return ideas.exportMarkdown(b.get("status"), b.get("q"), c.isAdmin() ? null : c.userId());
    }
}
