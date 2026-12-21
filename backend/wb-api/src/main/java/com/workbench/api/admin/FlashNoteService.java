package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import com.workbench.infra.m4.FlashNoteJpa;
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
    private final AiChatModelResolver chatResolver;

    public FlashNoteService(FlashNoteJpa notes, NoteLinkJpa noteLinks, AiChatModelResolver chatResolver) {
        this.notes = notes;
        this.noteLinks = noteLinks;
        this.chatResolver = chatResolver;
    }

    public TableDataInfo<FlashNoteEntity> page(String noteType, String keyword, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<FlashNoteEntity> page = notes.search(n(noteType), n(keyword), PageRequest.of(pn - 1, ps));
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
    public FlashNoteEntity update(FlashNoteEntity f) {
        if (f.id == null) throw new ServiceException("id 必填");
        FlashNoteEntity db = get(f.id);
        if (StringUtils.hasText(f.content)) db.content = f.content;
        db.title = f.title;
        if (StringUtils.hasText(f.noteType)) db.noteType = f.noteType;
        db.tags = f.tags;
        db.pinned = f.pinned != null ? f.pinned : db.pinned;
        db.remark = f.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        extractTags(db);
        notes.save(db);
        syncLinks(db);
        return db;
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
        for (Long id : ids) noteLinks.deleteBySourceNoteId(id);
        notes.deleteAllById(ids);
    }

    /** 逗号分隔批量删除（控制器用） */
    public void removeIds(String ids) {
        if (!StringUtils.hasText(ids)) return;
        delete(Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toList());
    }

    /** 双链：出链 + 入链（供前端展示关联） */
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
    public FlashNoteEntity merge(List<Long> ids) {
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
        FlashNoteEntity note = new FlashNoteEntity();
        note.title = "合并笔记 " + java.time.LocalDate.now();
        note.content = merged;
        note.noteType = "NOTE";
        note.source = "merge";
        note.sourceRef = "ids:" + ids;
        note.tags = mergedTags(sources);
        note.createTime = Instant.now();
        try { note.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        notes.save(note);
        return note;
    }

    /** AI：单篇整理重写（flash_organize），原地更新正文 */
    @Transactional
    public FlashNoteEntity organize(Long id) {
        FlashNoteEntity db = get(id);
        String organized = callAi(AiFeature.FLASH_ORGANIZE,
                "把以下笔记整理为结构清晰的 Markdown：修正口语表达、按逻辑分节、保留原意与关键细节，直接输出整理后的正文。\n\n"
                        + db.content);
        db.content = organized;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        extractTags(db);
        notes.save(db);
        syncLinks(db);
        return db;
    }

    private String callAi(AiFeature feature, String prompt) {
        var resolved = chatResolver.resolve(feature);
        try {
            String out = resolved.client().prompt()
                    .user(prompt)
                    .options(org.springframework.ai.openai.OpenAiChatOptions.builder()
                            .model(resolved.modelKey())
                            .temperature(1.0))
                    .call()
                    .content();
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
