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
    public void updateCategory(PromptCategoryEntity c) {
        if (c.id == null) throw new ServiceException("id 必填");
        PromptCategoryEntity db = getCategory(c.id);
        if (StringUtils.hasText(c.name)) db.name = c.name.trim();
        db.icon = c.icon;
        db.description = c.description;
        if (c.sort != null) db.sort = c.sort;
        if (StringUtils.hasText(c.status)) db.status = c.status;
        db.remark = c.remark;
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
    public void updatePrompt(PromptInfoEntity p) {
        if (p.id == null) throw new ServiceException("id 必填");
        PromptInfoEntity db = prompts.findById(p.id).orElseThrow(() -> new ServiceException("提示词不存在"));
        if (StringUtils.hasText(p.title)) db.title = p.title.trim();
        db.description = p.description;
        if (StringUtils.hasText(p.content)) db.content = p.content;
        db.negativeContent = p.negativeContent;
        db.categoryId = p.categoryId;
        if (StringUtils.hasText(p.promptType)) db.promptType = p.promptType;
        if (StringUtils.hasText(p.source)) db.source = p.source;
        if (StringUtils.hasText(p.isPublic)) db.isPublic = p.isPublic;
        if (StringUtils.hasText(p.status)) db.status = p.status;
        if (p.sort != null) db.sort = p.sort;
        if (p.usageCount != null) db.usageCount = p.usageCount;
        db.remark = p.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        prompts.save(db);
        // 图片/链接整体重建
        db.images = p.images == null ? List.of() : p.images;
        db.links = p.links == null ? List.of() : p.links;
        saveChildren(db);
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
        images.deleteByPromptId(p.id);
        links.deleteByPromptId(p.id);
        Instant now = Instant.now();
        String by;
        try { by = SecurityUtils.getLoginUser().getUsername(); } catch (Exception e) { by = ""; }
        if (p.images != null) {
            int sort = 0;
            for (PromptImageEntity img : p.images) {
                img.id = null;
                img.promptId = p.id;
                if (!StringUtils.hasText(img.imageUrl)) continue;
                if (img.sort == null) img.sort = sort;
                img.createBy = by;
                img.createTime = now;
                images.save(img);
                sort++;
            }
        }
        if (p.links != null) {
            int sort = 0;
            for (PromptLinkEntity link : p.links) {
                link.id = null;
                link.promptId = p.id;
                if (!StringUtils.hasText(link.title) || !StringUtils.hasText(link.url)) continue;
                if (link.sort == null) link.sort = sort;
                link.createBy = by;
                link.createTime = now;
                links.save(link);
                sort++;
            }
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
