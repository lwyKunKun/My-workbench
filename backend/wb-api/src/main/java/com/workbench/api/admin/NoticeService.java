package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysNoticeEntity;
import com.workbench.infra.sys.SysNoticeJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;

@Service
public class NoticeService {
    private final SysNoticeJpa notices;

    public NoticeService(SysNoticeJpa notices) {
        this.notices = notices;
    }

    public TableDataInfo<Map<String, Object>> page(String title, String type, String status, int pageNum, int pageSize) {
        Page<SysNoticeEntity> p = notices.search(
                title == null ? "" : title,
                type == null ? "" : type,
                status == null ? "" : status,
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SysNoticeEntity n : p.getContent()) rows.add(toVo(n));
        return TableDataInfo.of(rows, p.getTotalElements());
    }

    public Map<String, Object> detail(Long id) {
        return toVo(require(id));
    }

    @Transactional
    public void add(SysNoticeEntity e) {
        if (!StringUtils.hasText(e.noticeTitle)) throw new ServiceException("标题必填");
        if (!StringUtils.hasText(e.noticeType)) e.noticeType = "1";
        if (!StringUtils.hasText(e.status)) e.status = Constants.NORMAL;
        if (e.noticeContent == null) e.noticeContent = "";
        e.createTime = Instant.now();
        try { e.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        notices.save(e);
    }

    @Transactional
    public void update(SysNoticeEntity e) {
        if (e.noticeId == null) throw new ServiceException("noticeId 必填");
        SysNoticeEntity db = require(e.noticeId);
        if (StringUtils.hasText(e.noticeTitle)) db.noticeTitle = e.noticeTitle;
        if (StringUtils.hasText(e.noticeType)) db.noticeType = e.noticeType;
        if (e.noticeContent != null) db.noticeContent = e.noticeContent;
        if (StringUtils.hasText(e.status)) db.status = e.status;
        if (e.remark != null) db.remark = e.remark;
        notices.save(db);
    }

    @Transactional
    public void delete(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) notices.deleteById(id);
    }

    private SysNoticeEntity require(Long id) {
        return notices.findById(id).orElseThrow(() -> new ServiceException("公告不存在"));
    }

    private static Map<String, Object> toVo(SysNoticeEntity n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("noticeId", n.noticeId);
        m.put("noticeTitle", n.noticeTitle);
        m.put("noticeType", n.noticeType);
        m.put("noticeContent", n.noticeContent);
        m.put("status", n.status);
        m.put("createBy", n.createBy);
        m.put("createTime", n.createTime);
        m.put("remark", n.remark);
        return m;
    }
}
