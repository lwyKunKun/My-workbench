package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import com.workbench.infra.m4.FlashNoteJpa;
import com.workbench.infra.m4.NoteCollectionEntity;
import com.workbench.infra.m4.NoteCollectionItemEntity;
import com.workbench.infra.m4.NoteCollectionItemJpa;
import com.workbench.infra.m4.NoteCollectionJpa;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 笔记专栏合集（对齐 personal-work /flash/collection）。
 * 表 pw_note_collection / pw_note_collection_item 已在 V44 建好。
 */
@RestController
@RequestMapping("/flash/collection")
public class NoteCollectionController {

    private final NoteCollectionJpa collections;
    private final NoteCollectionItemJpa items;
    private final FlashNoteJpa notes;

    public NoteCollectionController(NoteCollectionJpa collections, NoteCollectionItemJpa items, FlashNoteJpa notes) {
        this.collections = collections;
        this.items = items;
        this.notes = notes;
    }

    @GetMapping("/list")
    public R<List<Map<String, Object>>> list() {
        SecurityUtils.getLoginUser();
        List<NoteCollectionEntity> all = collections.findByDeletedOrderBySortOrderAscIdAsc("0");
        List<Map<String, Object>> out = new ArrayList<>();
        for (NoteCollectionEntity c : all) {
            Map<String, Object> m = baseMap(c);
            m.put("chapterCount", items.findByCollectionIdOrderBySortOrderAscIdAsc(c.id).size());
            out.add(m);
        }
        return R.ok(out);
    }

    @GetMapping("/{id:\\d+}")
    public R<Map<String, Object>> detail(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(detailMap(require(id)));
    }

    @Log(title = "笔记专栏", businessType = "INSERT")
    @PostMapping
    @Transactional
    public R<Map<String, Object>> add(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        String title = str(body.get("title"));
        if (!StringUtils.hasText(title)) throw new ServiceException("专栏标题必填");
        NoteCollectionEntity c = new NoteCollectionEntity();
        c.title = title.trim();
        c.description = body.get("description") == null ? "" : String.valueOf(body.get("description"));
        c.coverColor = StringUtils.hasText(str(body.get("coverColor"))) ? str(body.get("coverColor")) : "sand";
        c.sortOrder = collections.findByDeletedOrderBySortOrderAscIdAsc("0").size();
        c.createTime = Instant.now();
        c.updateTime = c.createTime;
        c.deleted = "0";
        collections.save(c);
        return R.ok(detailMap(c));
    }

    @Log(title = "笔记专栏", businessType = "UPDATE")
    @PutMapping("/{id:\\d+}")
    @Transactional
    public R<Map<String, Object>> edit(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(id);
        if (StringUtils.hasText(str(body.get("title")))) c.title = str(body.get("title")).trim();
        if (body.get("description") != null) c.description = String.valueOf(body.get("description"));
        if (StringUtils.hasText(str(body.get("coverColor")))) c.coverColor = str(body.get("coverColor"));
        c.updateTime = Instant.now();
        collections.save(c);
        return R.ok(detailMap(c));
    }

    @Log(title = "笔记专栏", businessType = "DELETE")
    @DeleteMapping("/{id:\\d+}")
    @Transactional
    public R<Void> delete(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(id);
        c.deleted = "1";
        c.updateTime = Instant.now();
        collections.save(c);
        return R.ok();
    }

    @Log(title = "笔记专栏章节", businessType = "INSERT")
    @PostMapping("/{collectionId:\\d+}/items")
    @Transactional
    public R<Map<String, Object>> addItems(@PathVariable Long collectionId, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(collectionId);
        Object raw = body.get("noteIds");
        List<Long> noteIds = new ArrayList<>();
        if (raw instanceof Collection<?> col) {
            for (Object o : col) {
                Long id = toLong(o);
                if (id != null && !noteIds.contains(id)) noteIds.add(id);
            }
        }
        List<NoteCollectionItemEntity> existing = items.findByCollectionIdOrderBySortOrderAscIdAsc(collectionId);
        Set<Long> hasNote = existing.stream().map(i -> i.noteId).collect(Collectors.toSet());
        int sort = existing.stream().mapToInt(i -> i.sortOrder == null ? 0 : i.sortOrder).max().orElse(0) + 1;
        Instant now = Instant.now();
        for (Long noteId : noteIds) {
            if (hasNote.contains(noteId)) continue;
            if (notes.findById(noteId).isEmpty()) continue;
            NoteCollectionItemEntity item = new NoteCollectionItemEntity();
            item.collectionId = collectionId;
            item.noteId = noteId;
            item.sortOrder = sort++;
            item.createTime = now;
            items.save(item);
        }
        c.updateTime = now;
        collections.save(c);
        return R.ok(detailMap(c));
    }

    @Log(title = "笔记专栏章节", businessType = "UPDATE")
    @PutMapping("/{collectionId:\\d+}/items/{itemId:\\d+}")
    @Transactional
    public R<Map<String, Object>> updateItem(@PathVariable Long collectionId, @PathVariable Long itemId,
                                             @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(collectionId);
        NoteCollectionItemEntity item = items.findById(itemId).orElseThrow(() -> new ServiceException("章节不存在"));
        if (!collectionId.equals(item.collectionId)) throw new ServiceException("章节不属于该专栏");
        Object ct = body.get("chapterTitle");
        item.chapterTitle = ct == null || !StringUtils.hasText(String.valueOf(ct)) ? null : String.valueOf(ct).trim();
        items.save(item);
        return R.ok(detailMap(c));
    }

    @Log(title = "笔记专栏章节", businessType = "DELETE")
    @DeleteMapping("/{collectionId:\\d+}/items/{itemId:\\d+}")
    @Transactional
    public R<Map<String, Object>> removeItem(@PathVariable Long collectionId, @PathVariable Long itemId) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(collectionId);
        NoteCollectionItemEntity item = items.findById(itemId).orElseThrow(() -> new ServiceException("章节不存在"));
        if (!collectionId.equals(item.collectionId)) throw new ServiceException("章节不属于该专栏");
        items.delete(item);
        return R.ok(detailMap(c));
    }

    @Log(title = "笔记专栏章节排序", businessType = "UPDATE")
    @PutMapping("/{collectionId:\\d+}/items/order")
    @Transactional
    public R<Map<String, Object>> reorder(@PathVariable Long collectionId, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        NoteCollectionEntity c = require(collectionId);
        List<NoteCollectionItemEntity> existing = items.findByCollectionIdOrderBySortOrderAscIdAsc(collectionId);
        Map<Long, NoteCollectionItemEntity> byId = existing.stream().collect(Collectors.toMap(i -> i.id, i -> i));
        List<Long> order = new ArrayList<>();
        if (body.get("itemIds") instanceof Collection<?> col) {
            for (Object o : col) {
                Long id = toLong(o);
                if (id != null && byId.containsKey(id) && !order.contains(id)) order.add(id);
            }
        }
        for (NoteCollectionItemEntity i : existing) {
            if (!order.contains(i.id)) order.add(i.id);
        }
        for (int idx = 0; idx < order.size(); idx++) {
            NoteCollectionItemEntity it = byId.get(order.get(idx));
            it.sortOrder = idx;
            items.save(it);
        }
        return R.ok(detailMap(c));
    }

    private NoteCollectionEntity require(Long id) {
        NoteCollectionEntity c = collections.findById(id).orElseThrow(() -> new ServiceException("专栏不存在"));
        if ("1".equals(c.deleted)) throw new ServiceException("专栏已删除");
        return c;
    }

    private Map<String, Object> baseMap(NoteCollectionEntity c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", c.id);
        m.put("title", c.title);
        m.put("description", c.description);
        m.put("coverColor", c.coverColor);
        m.put("sortOrder", c.sortOrder);
        m.put("createTime", c.createTime);
        m.put("updateTime", c.updateTime);
        return m;
    }

    private Map<String, Object> detailMap(NoteCollectionEntity c) {
        Map<String, Object> m = baseMap(c);
        List<NoteCollectionItemEntity> rows = items.findByCollectionIdOrderBySortOrderAscIdAsc(c.id);
        Map<Long, FlashNoteEntity> noteMap = notes.findByIdIn(rows.stream().map(i -> i.noteId).toList())
                .stream().collect(Collectors.toMap(n -> n.id, n -> n));
        List<Map<String, Object>> chapters = new ArrayList<>();
        for (NoteCollectionItemEntity i : rows) {
            FlashNoteEntity note = noteMap.get(i.noteId);
            Map<String, Object> ch = new LinkedHashMap<>();
            ch.put("itemId", i.id);
            ch.put("noteId", i.noteId);
            ch.put("chapterTitle", i.chapterTitle);
            String fallbackTitle = note == null ? "笔记已删除" : (StringUtils.hasText(note.title) ? note.title : summarize(note.content));
            ch.put("noteTitle", fallbackTitle);
            ch.put("sortOrder", i.sortOrder);
            ch.put("noteUpdateTime", note != null ? note.updateTime : null);
            ch.put("createTime", i.createTime);
            chapters.add(ch);
        }
        m.put("chapters", chapters);
        return m;
    }

    private static String summarize(String content) {
        if (content == null) return "未命名笔记";
        String s = content.replaceAll("[#*`>\\-\\[\\]\\(\\)]", "").replaceAll("\\s+", " ").trim();
        return s.isEmpty() ? "未命名笔记" : (s.length() > 24 ? s.substring(0, 24) + "…" : s);
    }

    private static String str(Object o) { return o == null ? "" : String.valueOf(o); }

    private static Long toLong(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.longValue();
        try { return Long.parseLong(String.valueOf(o).trim()); } catch (Exception e) { return null; }
    }
}
