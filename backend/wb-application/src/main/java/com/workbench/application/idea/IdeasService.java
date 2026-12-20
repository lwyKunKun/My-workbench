package com.workbench.application.idea;

import com.workbench.domain.idea.Idea;
import com.workbench.domain.idea.IdeaRepository;
import com.workbench.domain.memory.MemoryWriter;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;

/** 想法库：表格 CRUD、筛选分页、AI 建议、导出 Markdown。 */
@Service
public class IdeasService {

    private static final Set<String> STATUSES = Set.of(
            Idea.ST_NEW, Idea.ST_FOLLOW, Idea.ST_HANDED, Idea.ST_DROP);
    private static final ZoneId SH = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyy-MM-dd");

    private final IdeaRepository ideas;
    private final MemoryWriter memory;

    public IdeasService(IdeaRepository ideas, MemoryWriter memory) {
        this.ideas = ideas;
        this.memory = memory;
    }

    public record Page(List<Idea> rows, int total, int page, int size, int pages) {
    }

    public Idea add(Long userId, String text, String tags) {
        String body = requireText(text, 2000);
        return ideas.save(Idea.newIdea(userId, body, cleanTags(tags)));
    }

    public Idea update(Long id, String text, String tags, String status, String advice,
                       Long callerId, boolean admin) {
        Idea cur = owned(id, callerId, admin);
        String t = text != null ? requireText(text, 2000) : cur.text();
        String tg = tags != null ? cleanTags(tags) : cur.tags();
        String st = status != null ? requireStatus(status) : cur.status();
        String adv = advice != null ? advice.trim() : (cur.advice() == null ? "" : cur.advice());
        if (adv.length() > 4000) {
            throw new IllegalArgumentException("建议太长（上限 4000 字）");
        }
        Instant adviceAt = cur.adviceAt();
        if (advice != null && !advice.isBlank()) {
            adviceAt = Instant.now();
        }
        return ideas.save(new Idea(cur.id(), cur.userId(), t, tg, st, adv, adviceAt,
                cur.rounds() == null ? List.of() : cur.rounds(),
                cur.createdAt(), Instant.now()));
    }

    /** 追加一轮「接着聊」（主人话 + AI 要点）。 */
    public Idea appendRound(Long id, String user, String ai, Long callerId, boolean admin) {
        Idea cur = owned(id, callerId, admin);
        String u = user == null ? "" : user.trim();
        String a = ai == null ? "" : ai.trim();
        if (u.isEmpty() && a.isEmpty()) {
            throw new IllegalArgumentException("这一轮是空的——主人和 AI 至少记一样");
        }
        if (u.length() > 2000) throw new IllegalArgumentException("主人的话太长（上限 2000 字）");
        if (a.length() > 4000) throw new IllegalArgumentException("回复太长（上限 4000 字）");
        List<Idea.IdeaRound> rounds = new ArrayList<>(cur.rounds() == null ? List.of() : cur.rounds());
        rounds.add(new Idea.IdeaRound(System.currentTimeMillis(), u, a));
        return ideas.save(new Idea(cur.id(), cur.userId(), cur.text(), cur.tags(), cur.status(),
                cur.advice(), cur.adviceAt(), rounds, cur.createdAt(), Instant.now()));
    }

    public Idea setStatus(Long id, String status, Long callerId, boolean admin) {
        return update(id, null, null, status, null, callerId, admin);
    }

    public Idea setAdvice(Long id, String advice, Long callerId, boolean admin) {
        if (advice == null || advice.isBlank()) {
            throw new IllegalArgumentException("建议不能空");
        }
        return update(id, null, null, null, advice, callerId, admin);
    }

    public void delete(Long id, Long callerId, boolean admin) {
        owned(id, callerId, admin);
        ideas.delete(id);
    }

    public Page list(String status, String q, Long userId, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        List<Idea> all = ideas.filter(normalizeFilterStatus(status), q, userId);
        int total = all.size();
        int pages = Math.max(1, (int) Math.ceil(total / (double) sz));
        int pg = Math.min(Math.max(page, 1), pages);
        int from = (pg - 1) * sz;
        int to = Math.min(from + sz, total);
        List<Idea> slice = from >= total ? List.of() : all.subList(from, to);
        return new Page(slice, total, pg, sz, pages);
    }

    public int countOpen(Long userId) {
        return (int) ideas.filter(null, null, userId).stream()
                .filter(i -> Idea.ST_NEW.equals(i.status()) || Idea.ST_FOLLOW.equals(i.status()))
                .count();
    }

    public Map<String, Object> exportMarkdown(String status, String q, Long userId) {
        List<Idea> rows = ideas.filter(normalizeFilterStatus(status), q, userId);
        String md = toMarkdown(rows, status, q);
        memory.writeText("ideas/想法库导出.md", md);
        return Map.of("count", rows.size(), "path", "ideas/想法库导出.md", "markdown", md);
    }

    private static String toMarkdown(List<Idea> rows, String status, String q) {
        StringBuilder sb = new StringBuilder();
        sb.append("# 想法库\n\n");
        sb.append("> 共 ").append(rows.size()).append(" 条");
        if (q != null && !q.isBlank()) {
            sb.append("；关键词「").append(q).append("」");
        }
        if (status != null && !status.isBlank()) {
            sb.append("；状态「").append(status).append("」");
        }
        sb.append("。导出时间 ").append(DAY.format(Instant.now().atZone(SH))).append("。\n\n");
        sb.append("| 编号 | 日期 | 标签 | 状态 | 想法 | AI建议 |\n");
        sb.append("|---|---|---|---|---|---|\n");
        if (rows.isEmpty()) {
            sb.append("| （空） | | | | | |\n");
            return sb.toString();
        }
        for (Idea r : rows) {
            sb.append("| #").append(r.id())
                    .append(" | ").append(mdCell(dayOf(r.createdAt())))
                    .append(" | ").append(mdCell(r.tags()))
                    .append(" | ").append(mdCell(r.status()))
                    .append(" | ").append(mdCell(r.text()))
                    .append(" | ").append(mdCell(r.advice()))
                    .append(" |\n");
        }
        return sb.toString();
    }

    private static String dayOf(Instant t) {
        if (t == null) {
            return "";
        }
        return DAY.format(t.atZone(SH));
    }

    private static String mdCell(String s) {
        String raw = s == null ? "" : s;
        return raw.replace("|", "\\|").replace("\r\n", "<br>").replace("\n", "<br>").trim();
    }

    private Idea owned(Long id, Long callerId, boolean admin) {
        Idea idea = ideas.findById(id)
                .orElseThrow(() -> new NoSuchElementException("想法不存在: " + id));
        if (!admin && idea.userId() != null && !idea.userId().equals(callerId)) {
            throw new IllegalStateException("这不是你的想法");
        }
        return idea;
    }

    private static String requireText(String text, int max) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("想法正文不能空");
        }
        String t = text.trim();
        if (t.length() > max) {
            throw new IllegalArgumentException("想法太长（上限 " + max + " 字）");
        }
        return t;
    }

    private static String requireStatus(String status) {
        String s = normalizeFilterStatus(status);
        if (s == null || s.isEmpty() || !STATUSES.contains(s)) {
            throw new IllegalArgumentException("不认识的状态: " + status);
        }
        return s;
    }

    private static String normalizeFilterStatus(String status) {
        if (status == null || status.isBlank()) {
            return "";
        }
        String t = status.trim();
        if ("open".equalsIgnoreCase(t)) return Idea.ST_NEW;
        if ("done".equalsIgnoreCase(t)) return Idea.ST_HANDED;
        if ("dropped".equalsIgnoreCase(t) || "drop".equalsIgnoreCase(t)) return Idea.ST_DROP;
        if ("doing".equalsIgnoreCase(t) || "follow".equalsIgnoreCase(t)) return Idea.ST_FOLLOW;
        return t;
    }

    private static String cleanTags(String tags) {
        if (tags == null || tags.isBlank()) {
            return "";
        }
        String[] parts = tags.split("[,，、\\s]+");
        StringBuilder out = new StringBuilder();
        int n = 0;
        for (String p : parts) {
            String t = p.trim();
            if (t.isEmpty()) continue;
            if (t.length() > 20) t = t.substring(0, 20);
            if (out.length() > 0) out.append('、');
            out.append(t);
            n++;
            if (n >= 8) break;
        }
        return out.toString();
    }
}
