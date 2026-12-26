package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.dev.DevResourceEntity;
import com.workbench.infra.dev.DevResourceJpa;
import com.workbench.infra.dev.DevTemplateEntity;
import com.workbench.infra.dev.DevTemplateJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;

/** 开发资源：模板库 + 工具收藏（移植 personal-work dev 模块）。 */
@Service
public class DevResourceService {
    private final DevTemplateJpa templates;
    private final DevResourceJpa resources;

    public DevResourceService(DevTemplateJpa templates, DevResourceJpa resources) {
        this.templates = templates;
        this.resources = resources;
    }

    // ---------- 模板库 ----------

    public TableDataInfo<DevTemplateEntity> pageTemplates(String title, String status, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<DevTemplateEntity> page = templates.search(n(title), n(status), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public DevTemplateEntity getTemplate(Long id) {
        return templates.findById(id).orElseThrow(() -> new ServiceException("模板不存在"));
    }

    @Transactional
    public void addTemplate(DevTemplateEntity t) {
        if (!StringUtils.hasText(t.title)) throw new ServiceException("标题必填");
        if (!StringUtils.hasText(t.content)) throw new ServiceException("内容必填");
        if (t.sort == null) t.sort = 0;
        if (!StringUtils.hasText(t.status)) t.status = Constants.NORMAL;
        t.createTime = Instant.now();
        try { t.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        templates.save(t);
    }

    @Transactional
    public void updateTemplate(DevTemplateEntity t) {
        if (t.id == null) throw new ServiceException("id 必填");
        DevTemplateEntity db = templates.findById(t.id).orElseThrow(() -> new ServiceException("模板不存在"));
        if (StringUtils.hasText(t.title)) db.title = t.title.trim();
        if (t.intro != null) db.intro = t.intro;
        if (StringUtils.hasText(t.content)) db.content = t.content;
        if (StringUtils.hasText(t.status)) db.status = t.status;
        if (t.sort != null) db.sort = t.sort;
        if (t.remark != null) db.remark = t.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        templates.save(db);
    }

    @Transactional
    public void deleteTemplates(Long[] ids) {
        if (ids != null) for (Long id : ids) templates.deleteById(id);
    }

    // ---------- 工具收藏 ----------

    public TableDataInfo<DevResourceEntity> pageResources(String name, String resourceType, String status,
                                                          int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<DevResourceEntity> page = resources.search(n(name), n(resourceType), n(status), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public DevResourceEntity getResource(Long id) {
        return resources.findById(id).orElseThrow(() -> new ServiceException("资源不存在"));
    }

    @Transactional
    public void addResource(DevResourceEntity r) {
        if (!StringUtils.hasText(r.name)) throw new ServiceException("名称必填");
        if (!StringUtils.hasText(r.resourceType)) throw new ServiceException("类型必填");
        if (!StringUtils.hasText(r.address)) throw new ServiceException("地址必填");
        if (r.sort == null) r.sort = 0;
        if (!StringUtils.hasText(r.status)) r.status = Constants.NORMAL;
        r.createTime = Instant.now();
        try { r.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        resources.save(r);
    }

    @Transactional
    public void updateResource(DevResourceEntity r) {
        if (r.id == null) throw new ServiceException("id 必填");
        DevResourceEntity db = resources.findById(r.id).orElseThrow(() -> new ServiceException("资源不存在"));
        if (StringUtils.hasText(r.name)) db.name = r.name.trim();
        if (StringUtils.hasText(r.resourceType)) db.resourceType = r.resourceType;
        if (r.intro != null) db.intro = r.intro;
        if (StringUtils.hasText(r.address)) db.address = r.address.trim();
        if (StringUtils.hasText(r.status)) db.status = r.status;
        if (r.sort != null) db.sort = r.sort;
        if (r.remark != null) db.remark = r.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        resources.save(db);
    }

    @Transactional
    public void deleteResources(Long[] ids) {
        if (ids != null) for (Long id : ids) resources.deleteById(id);
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
