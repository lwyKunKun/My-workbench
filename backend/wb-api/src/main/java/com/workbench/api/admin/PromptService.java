package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.prompt.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.*;

/** 提示词管理：分类 + 提示词（含图片/链接子表，移植 personal-work prompt 模块）。 */
@Service
public class PromptService {
    private final PromptCategoryJpa categories;
    private final PromptInfoJpa prompts;
    private final PromptImageJpa images;
    private final PromptLinkJpa links;

    public PromptService(PromptCategoryJpa categories, PromptInfoJpa prompts,
                         PromptImageJpa images, PromptLinkJpa links) {
        this.categories = categories;
        this.prompts = prompts;
        this.images = images;
        this.links = links;
    }

    // ---------- 分类 ----------

    public List<PromptCategoryEntity> listCategories(String name, String status) {
        List<PromptCategoryEntity> all = categories.findAllByOrderBySortAscIdDesc();
        return all.stream()
                .filter(c -> !StringUtils.hasText(name) || (c.name != null && c.name.contains(name.trim())))
                .filter(c -> !StringUtils.hasText(status) || status.equals(c.status))
                .toList();
    }

    public PromptCategoryEntity getCategory(Long id) {
        return categories.findById(id).orElseThrow(() -> new ServiceException("分类不存在"));
    }

    @Transactional
    public void addCategory(PromptCategoryEntity c) {
        if (!StringUtils.hasText(c.name)) throw new ServiceException("分类名称必填");
        if (c.sort == null) c.sort = 0;
        if (!StringUtils.hasText(c.status)) c.status = Constants.NORMAL;
        c.createTime = Instant.now();
        try { c.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        categories.save(c);
    }

    @Transactional
    public void updateCategory(Map<String, Object> body) {
        Object idObj = body.get("id");
        if (idObj == null) throw new ServiceException("id 必填");
        PromptCategoryEntity db = getCategory(Long.valueOf(String.valueOf(idObj)));
        if (body.containsKey("name") && body.get("name") != null && StringUtils.hasText(String.valueOf(body.get("name")))) {
            db.name = String.valueOf(body.get("name")).trim();
        }
        if (body.containsKey("icon")) db.icon = body.get("icon") == null ? null : String.valueOf(body.get("icon"));
        if (body.containsKey("description")) db.description = body.get("description") == null ? null : String.valueOf(body.get("description"));
        if (body.containsKey("sort") && body.get("sort") instanceof Number n) db.sort = n.intValue();
        if (body.containsKey("status") && body.get("status") != null) db.status = String.valueOf(body.get("status"));
        if (body.containsKey("remark")) db.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        categories.save(db);
    }

    @Transactional
    public void deleteCategories(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            long used = prompts.countByCategoryId(id);
            if (used > 0) throw new ServiceException("分类下存在 " + used + " 条提示词，不允许删除");
            categories.deleteById(id);
        }
    }

    // ---------- 提示词 ----------

    public TableDataInfo<PromptInfoEntity> pagePrompts(String title, Long categoryId, String promptType,
                                                       String status, String isPublic, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<PromptInfoEntity> page = prompts.search(n(title), categoryId, n(promptType), n(status), n(isPublic),
                PageRequest.of(pn - 1, ps));
        List<PromptInfoEntity> rows = page.getContent();
        for (PromptInfoEntity r : rows) {
            if (r.images == null) r.images = List.of();
            if (r.links == null) r.links = List.of();
        }
        backfillCategoryNames(rows);
        return TableDataInfo.of(rows, page.getTotalElements());
    }

    public PromptInfoEntity getPrompt(Long id) {
        PromptInfoEntity p = prompts.findById(id).orElseThrow(() -> new ServiceException("提示词不存在"));
        p.images = images.findByPromptIdOrderBySortAscIdAsc(id);
        p.links = links.findByPromptIdOrderBySortAscIdAsc(id);
        backfillCategoryNames(List.of(p));
        return p;
    }

    @Transactional
    public void addPrompt(PromptInfoEntity p) {
        if (!StringUtils.hasText(p.title)) throw new ServiceException("标题必填");
        if (!StringUtils.hasText(p.content)) throw new ServiceException("内容必填");
        if (p.categoryId != null && !categories.existsById(p.categoryId)) {
            throw new ServiceException("所属分类不存在");
        }
        if (p.promptType == null) p.promptType = "text";
        if (p.source == null) p.source = "original";
        if (!StringUtils.hasText(p.isPublic)) p.isPublic = "0";
        if (!StringUtils.hasText(p.status)) p.status = Constants.NORMAL;
        if (p.sort == null) p.sort = 0;
        if (p.usageCount == null) p.usageCount = 0;
        p.createTime = Instant.now();
        try { p.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        prompts.save(p);
        saveChildren(p);
    }

    @Transactional
    public void updatePrompt(Map<String, Object> body) {
        Object idObj = body.get("id");
        if (idObj == null) throw new ServiceException("id 必填");
        Long pid = Long.valueOf(String.valueOf(idObj));
        PromptInfoEntity db = prompts.findById(pid).orElseThrow(() -> new ServiceException("提示词不存在"));
        if (body.containsKey("title") && body.get("title") != null && StringUtils.hasText(String.valueOf(body.get("title")))) {
            db.title = String.valueOf(body.get("title")).trim();
        }
        if (body.containsKey("description")) db.description = body.get("description") == null ? null : String.valueOf(body.get("description"));
        if (body.containsKey("content") && body.get("content") != null && StringUtils.hasText(String.valueOf(body.get("content")))) {
            db.content = String.valueOf(body.get("content"));
        }
        if (body.containsKey("negativeContent")) db.negativeContent = body.get("negativeContent") == null ? null : String.valueOf(body.get("negativeContent"));
        if (body.containsKey("categoryId")) {
            Object cv = body.get("categoryId");
            db.categoryId = (cv == null || String.valueOf(cv).isBlank()) ? null : Long.valueOf(String.valueOf(cv));
        }
        if (body.containsKey("promptType") && body.get("promptType") != null) db.promptType = String.valueOf(body.get("promptType"));
        if (body.containsKey("source") && body.get("source") != null) db.source = String.valueOf(body.get("source"));
        if (body.containsKey("isPublic") && body.get("isPublic") != null) db.isPublic = String.valueOf(body.get("isPublic"));
        if (body.containsKey("status") && body.get("status") != null) db.status = String.valueOf(body.get("status"));
        if (body.containsKey("sort") && body.get("sort") instanceof Number n) db.sort = n.intValue();
        if (body.get("usageCount") instanceof Number n) db.usageCount = n.intValue();
        if (body.containsKey("remark")) db.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        prompts.save(db);
        // 图片/链接仅在请求显式携带时重建对应子表，未携带则保留原有数据
        if (body.containsKey("images")) saveImages(pid, toListOfMaps(body.get("images")).stream().map(m -> {
            m.remove("createTime"); m.remove("updateTime");
            return mapper().convertValue(m, PromptImageEntity.class);
        }).toList());
        if (body.containsKey("links")) saveLinks(pid, toListOfMaps(body.get("links")).stream().map(m -> {
            m.remove("createTime"); m.remove("updateTime");
            return mapper().convertValue(m, PromptLinkEntity.class);
        }).toList());
    }

    private static com.fasterxml.jackson.databind.ObjectMapper mapper() {
        return new com.fasterxml.jackson.databind.ObjectMapper();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> toListOfMaps(Object val) {
        if (!(val instanceof List<?> list)) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> m) out.add(new java.util.LinkedHashMap<>((Map<String, Object>) m));
        }
        return out;
    }

    @Transactional
    public void deletePrompts(Long[] ids) {
        if (ids == null || ids.length == 0) return;
        List<Long> idList = Arrays.asList(ids);
        images.deleteByPromptIdIn(idList);
        links.deleteByPromptIdIn(idList);
        prompts.deleteAllById(idList);
    }

    /** 图片/链接随主表整体重建（对齐 personal-work：以提交内容为准） */
    private void saveChildren(PromptInfoEntity p) {
        if (p.images != null) saveImages(p.id, p.images);
        if (p.links != null) saveLinks(p.id, p.links);
    }

    private void saveImages(Long promptId, List<PromptImageEntity> imgs) {
        images.deleteByPromptId(promptId);
        Instant now = Instant.now();
        String by;
        try { by = SecurityUtils.getLoginUser().getUsername(); } catch (Exception e) { by = ""; }
        int sort = 0;
        for (PromptImageEntity img : imgs) {
            img.id = null;
            img.promptId = promptId;
            if (!StringUtils.hasText(img.imageUrl)) continue;
            if (img.sort == null) img.sort = sort;
            img.createBy = by;
            img.createTime = now;
            images.save(img);
            sort++;
        }
    }

    private void saveLinks(Long promptId, List<PromptLinkEntity> ls) {
        links.deleteByPromptId(promptId);
        Instant now = Instant.now();
        String by;
        try { by = SecurityUtils.getLoginUser().getUsername(); } catch (Exception e) { by = ""; }
        int sort = 0;
        for (PromptLinkEntity link : ls) {
            link.id = null;
            link.promptId = promptId;
            if (!StringUtils.hasText(link.title) || !StringUtils.hasText(link.url)) continue;
            if (link.sort == null) link.sort = sort;
            link.createBy = by;
            link.createTime = now;
            links.save(link);
            sort++;
        }
    }

    private void backfillCategoryNames(List<PromptInfoEntity> rows) {
        if (rows.isEmpty()) return;
        Map<Long, String> names = new HashMap<>();
        for (PromptInfoEntity r : rows) {
            if (r.categoryId == null) continue;
            String name = names.computeIfAbsent(r.categoryId, cid ->
                    categories.findById(cid).map(c -> c.name).orElse(null));
            r.categoryName = name;
        }
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
