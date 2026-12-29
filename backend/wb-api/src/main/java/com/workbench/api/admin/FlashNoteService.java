package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import com.workbench.infra.m4.FlashNoteJpa;
import com.workbench.infra.m4.NoteCollectionItemJpa;
import com.workbench.infra.m4.NoteLinkEntity;
import com.workbench.infra.m4.NoteLinkJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 闪念/笔记（Blinko 风格，FLASH 与 NOTE 共表；移植 personal-work flash 模块）。
 * 双链：正文 [[note:{id}|{title}]] 保存时解析写入 pw_note_link。
 * AI：merge（flash_merge 多条闪念合并成笔记）/ organize（flash_organize 单篇整理）。
 */
@Service
public class FlashNoteService {

    private static final Pattern WIKI_LINK = Pattern.compile("\\[\\[note:(\\d+)\\|([^\\]]*)]]");

    private final FlashNoteJpa notes;
    private final NoteLinkJpa noteLinks;
    private final NoteCollectionItemJpa collectionItems;
    private final AiChatModelResolver chatResolver;
    private final AiUsageService usageService;

    public FlashNoteService(FlashNoteJpa notes, NoteLinkJpa noteLinks, NoteCollectionItemJpa collectionItems,
                            AiChatModelResolver chatResolver, AiUsageService usageService) {
        this.notes = notes;
        this.noteLinks = noteLinks;
        this.collectionItems = collectionItems;
        this.chatResolver = chatResolver;
        this.usageService = usageService;
    }

    public TableDataInfo<FlashNoteEntity> page(String noteType, String keyword, String pinned, String tag,
                                               int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<FlashNoteEntity> page = notes.search(n(noteType), n(keyword), n(pinned), n(tag), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public FlashNoteEntity get(Long id) {
        return notes.findById(id).orElseThrow(() -> new ServiceException("笔记不存在"));
    }

    /** 全量标签（逗号拆分去重计数） */
    public List<Map<String, Object>> tagSummary() {
        Map<String, Integer> count = new LinkedHashMap<>();
        for (String raw : notes.allTags()) {
            for (String tag : raw.split(",")) {
                String t = tag.trim();
                if (t.isEmpty()) continue;
                count.merge(t, 1, Integer::sum);
            }
        }
        return count.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(e -> Map.<String, Object>of("tag", e.getKey(), "count", e.getValue()))
                .toList();
    }

    @Transactional
    public FlashNoteEntity add(FlashNoteEntity f) {
        if (!StringUtils.hasText(f.content)) throw new ServiceException("内容必填");
        if (f.noteType == null || !StringUtils.hasText(f.noteType)) f.noteType = "FLASH";
        if (f.source == null || !StringUtils.hasText(f.source)) f.source = "manual";
        f.createTime = Instant.now();
        try { f.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        extractTags(f);
        notes.save(f);
        syncLinks(f);
        return f;
    }

    @Transactional
    public FlashNoteEntity update(Map<String, Object> body) {
        Object idObj = body.get("id");
        if (idObj == null || String.valueOf(idObj).isBlank()) throw new ServiceException("id 必填");
        Long id = Long.valueOf(String.valueOf(idObj));
        FlashNoteEntity db = get(id);
        if (body.containsKey("content") && body.get("content") != null) {
            db.content = String.valueOf(body.get("content"));
        }
        if (body.containsKey("title")) {
            String t = body.get("title") == null ? null : String.valueOf(body.get("title")).trim();
            if (t != null && t.length() > 200) throw new ServiceException("标题长度不能超过 200");
            db.title = t;
        }
        if (body.containsKey("noteType") && body.get("noteType") != null) {
            String nt = String.valueOf(body.get("noteType"));
            if ("FLASH".equals(nt) || "NOTE".equals(nt)) db.noteType = nt;
        }
        // 仅在请求显式携带 tags 时才更新，未携带时保留原标签（实体默认 "" 不能作为判断依据）
        if (body.containsKey("tags")) {
            Object tv = body.get("tags");
            if (tv instanceof java.util.Collection<?> col) {
                java.util.List<String> parts = new ArrayList<>();
                for (Object o : col) if (o != null && StringUtils.hasText(String.valueOf(o))) parts.add(String.valueOf(o).trim());
                db.tags = String.join(",", parts);
            } else {
                db.tags = tv == null ? "" : String.valueOf(tv);
            }
        }
        if (body.containsKey("pinned") && body.get("pinned") != null) {
            String pin = String.valueOf(body.get("pinned"));
            if ("0".equals(pin) || "1".equals(pin)) db.pinned = pin;
        }
        if (body.containsKey("ragSync") && body.get("ragSync") != null) {
            String rs = String.valueOf(body.get("ragSync"));
            if ("0".equals(rs) || "1".equals(rs)) db.ragSync = rs;
        }
        if (body.containsKey("remark")) {
            String r = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
            if (r != null && r.length() > 500) throw new ServiceException("备注长度不能超过 500");
            db.remark = r;
        }
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        extractTags(db);
        notes.save(db);
        syncLinks(db);
        return db;
    }

    /** 指定置顶状态（幂等），pinned 非 0/1 时退化为反转 */
    @Transactional
    public void setPinned(Long id, String pinned) {
        if ("0".equals(pinned) || "1".equals(pinned)) {
            FlashNoteEntity db = get(id);
            db.pinned = pinned;
            db.updateTime = Instant.now();
            notes.save(db);
        } else {
            togglePin(id);
        }
    }

    @Transactional
    public void togglePin(Long id) {
        FlashNoteEntity db = get(id);
        db.pinned = "0".equals(db.pinned) ? "1" : "0";
        db.updateTime = Instant.now();
        notes.save(db);
    }

    /** 闪念 → 笔记（convert） */
    @Transactional
    public FlashNoteEntity convert(Long id) {
        FlashNoteEntity db = get(id);
        db.noteType = "NOTE";
        db.updateTime = Instant.now();
        notes.save(db);
        return db;
    }

    @Transactional
    public void delete(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        for (Long id : ids) {
            noteLinks.deleteBySourceNoteId(id);
            // 以被删笔记为目标的入链、专栏章节映射一并清理，避免死链与「笔记已删除」残留章节
            noteLinks.deleteByTargetNoteId(id);
            collectionItems.deleteByNoteId(id);
        }
        notes.deleteAllById(ids);
    }

    /** 逗号分隔批量删除（控制器用）。事务必须加在这里：delete 由 this 调用，其注解不经过代理 */
    @Transactional
    public void removeIds(String ids) {
        if (!StringUtils.hasText(ids)) return;
        delete(Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toList());
    }

    /** 双链：出链 + 入链（供前端展示关联） */
    /** 批量解析双链目标标题与存在状态（对齐 personal-work NoteRef） */
    public List<Map<String, Object>> refStatuses(List<Long> ids) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Long id : ids) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", id);
            var found = notes.findById(id);
            m.put("exists", found.isPresent());
            m.put("title", found.map(t -> StringUtils.hasText(t.title) ? t.title : snippet(t.content)).orElse(null));
            out.add(m);
        }
        return out;
    }

    public Map<String, Object> refs(Long id) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> outgoing = new ArrayList<>();
        for (var l : noteLinks.findBySourceNoteId(id)) {
            notes.findById(l.targetNoteId).ifPresent(t -> outgoing.add(Map.of(
                    "noteId", t.id, "title", StringUtils.hasText(t.title) ? t.title : snippet(t.content))));
        }
        out.put("outgoing", outgoing);
        List<Map<String, Object>> incoming = new ArrayList<>();
        for (var l : noteLinks.findByTargetNoteId(id)) {
            notes.findById(l.sourceNoteId).ifPresent(s -> incoming.add(Map.of(
                    "noteId", s.id, "title", StringUtils.hasText(s.title) ? s.title : snippet(s.content))));
        }
        out.put("incoming", incoming);
        return out;
    }

    /** AI：多条闪念合并为一篇结构化笔记（flash_merge 绑定的模型） */
    @Transactional
    public Map<String, String> mergeDraft(List<Long> ids) {
        if (ids == null || ids.size() < 2) throw new ServiceException("请选择至少 2 条闪念");
        List<FlashNoteEntity> sources = notes.findByIdIn(ids);
        if (sources.size() < 2) throw new ServiceException("所选闪念不存在或不足 2 条");
        StringBuilder sb = new StringBuilder();
        int i = 1;
        for (FlashNoteEntity s : sources) {
            sb.append("[").append(i++).append("] ").append(s.content).append("\n\n");
        }
        String merged = callAi(AiFeature.FLASH_MERGE,
                "把以下多条闪念整理成一篇结构清晰的 Markdown 笔记：合并重复内容、按主题分节、保留关键细节，直接输出笔记正文。\n\n"
                        + sb);
        String title = extractHeadingTitle(merged, "合并笔记 " + java.time.LocalDate.now());
        Map<String, String> draft = new LinkedHashMap<>();
        draft.put("title", title);
        draft.put("content", stripLeadingHeading(merged));
        return draft;
    }

    /** AI：单篇整理重写（flash_organize），原地更新正文 */
    @Transactional
    public Map<String, String> organizeDraft(Long id) {
        FlashNoteEntity db = get(id);
        String organized = callAi(AiFeature.FLASH_ORGANIZE,
                "把以下笔记整理为结构清晰的 Markdown：修正口语表达、按逻辑分节、保留原意与关键细节，直接输出整理后的正文。\n\n"
                        + db.content);
        Map<String, String> draft = new LinkedHashMap<>();
        draft.put("title", StringUtils.hasText(db.title) ? db.title : extractHeadingTitle(organized, "整理笔记"));
        draft.put("content", stripLeadingHeading(organized));
        return draft;
    }

    private static String extractHeadingTitle(String md, String fallback) {
        if (md != null) {
            for (String line : md.split("\n")) {
                String t = line.trim();
                if (t.startsWith("#")) {
                    String v = t.replaceFirst("^#+\s*", "").trim();
                    if (!v.isEmpty()) return v.length() > 80 ? v.substring(0, 80) : v;
                }
            }
        }
        return fallback;
    }

    private static String stripLeadingHeading(String md) {
        if (md == null) return "";
        String trimmed = md.stripLeading();
        if (trimmed.startsWith("# ")) {
            int idx = trimmed.indexOf('\n');
            return idx >= 0 ? trimmed.substring(idx + 1).stripLeading() : "";
        }
        return md;
    }

    private String callAi(AiFeature feature, String prompt) {
        var resolved = chatResolver.resolve(feature);
        long start = System.currentTimeMillis();
        try {
            var response = resolved.client().prompt()
                    .user(prompt)
                    .options(resolved.optionsBuilder())
                    .call()
                    .chatResponse();
            usageService.recordChat(feature.code, resolved.modelId(), resolved.modelName(), response, start);
            String out = response == null || response.getResult() == null || response.getResult().getOutput() == null
                    ? null : response.getResult().getOutput().getText();
            if (!StringUtils.hasText(out)) throw new ServiceException("AI 返回为空");
            return out.strip();
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("AI 调用失败：" + e.getMessage());
        }
    }

    /** 正文 #标签 提取合并进 tags 字段 */
    private void extractTags(FlashNoteEntity f) {
        Set<String> tags = new LinkedHashSet<>();
        if (StringUtils.hasText(f.tags)) {
            for (String t : f.tags.split(",")) {
                String v = t.trim();
                if (!v.isEmpty()) tags.add(v.startsWith("#") ? v.substring(1) : v);
            }
        }
        Matcher m = Pattern.compile("(?:^|\\s)#([^\\s#]+)").matcher(f.content == null ? "" : f.content);
        while (m.find()) tags.add(m.group(1));
        f.tags = String.join(",", tags);
    }

    /** 保存时解析双链：先删旧出链再重建（目标必须存在） */
    private void syncLinks(FlashNoteEntity f) {
        noteLinks.deleteBySourceNoteId(f.id);
        if (f.content == null) return;
        Matcher m = WIKI_LINK.matcher(f.content);
        Set<Long> seen = new LinkedHashSet<>();
        while (m.find()) {
            Long target = Long.valueOf(m.group(1));
            if (target.equals(f.id) || seen.contains(target)) continue;
            if (notes.existsById(target)) seen.add(target);
        }
        for (Long target : seen) {
            NoteLinkEntity link = new NoteLinkEntity();
            link.sourceNoteId = f.id;
            link.targetNoteId = target;
            link.createTime = Instant.now();
            noteLinks.save(link);
        }
    }

    private String mergedTags(List<FlashNoteEntity> sources) {
        Set<String> tags = new LinkedHashSet<>();
        for (FlashNoteEntity s : sources) {
            if (!StringUtils.hasText(s.tags)) continue;
            for (String t : s.tags.split(",")) {
                String v = t.trim();
                if (!v.isEmpty()) tags.add(v);
            }
        }
        return String.join(",", tags);
    }

    private static String snippet(String s) {
        if (s == null) return "";
        String one = s.replace("\n", " ").strip();
        return one.length() > 40 ? one.substring(0, 40) + "…" : one;
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
