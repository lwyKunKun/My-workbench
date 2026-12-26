package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;

@Service
public class DictService {
    private final SysDictTypeJpa types;
    private final SysDictDataJpa data;

    public DictService(SysDictTypeJpa types, SysDictDataJpa data) {
        this.types = types;
        this.data = data;
    }

    public List<SysDictTypeEntity> listTypes(String dictName, String status) {
        return types.findAllByOrderBySortAscIdAsc().stream()
                .filter(t -> !StringUtils.hasText(dictName) || (t.dictName != null && t.dictName.contains(dictName)))
                .filter(t -> !StringUtils.hasText(status) || status.equals(t.status))
                .toList();
    }

    /** 分页：字典类型（dictName 模糊 + status） */
    public TableDataInfo<SysDictTypeEntity> pageTypes(String dictName, String status, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<SysDictTypeEntity> page = types.search(n(dictName), n(status), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    public SysDictTypeEntity getType(Long id) {
        return types.findById(id).orElseThrow(() -> new ServiceException("字典类型不存在"));
    }

    @Transactional
    public void addType(SysDictTypeEntity e) {
        if (!StringUtils.hasText(e.dictName) || !StringUtils.hasText(e.dictType)) {
            throw new ServiceException("字典名称与类型标识必填");
        }
        if (types.existsByDictType(e.dictType.trim())) throw new ServiceException("字典类型已存在");
        e.dictType = e.dictType.trim();
        e.dictName = e.dictName.trim();
        if (e.sort == null) e.sort = 0;
        if (!StringUtils.hasText(e.status)) e.status = Constants.NORMAL;
        e.createTime = Instant.now();
        try { e.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        types.save(e);
    }

    @Transactional
    public void updateType(SysDictTypeEntity e) {
        if (e.id == null) throw new ServiceException("id 必填");
        SysDictTypeEntity db = getType(e.id);
        String oldType = db.dictType;
        if (StringUtils.hasText(e.dictName)) db.dictName = e.dictName.trim();
        if (StringUtils.hasText(e.dictType) && !e.dictType.equals(oldType)) {
            if (types.existsByDictType(e.dictType.trim())) throw new ServiceException("字典类型已存在");
            // 同步 data 的 type 键
            List<SysDictDataEntity> rows = data.findByDictTypeOrderBySortAscIdAsc(oldType);
            for (SysDictDataEntity d : rows) {
                d.dictType = e.dictType.trim();
                data.save(d);
            }
            db.dictType = e.dictType.trim();
        }
        if (e.sort != null) db.sort = e.sort;
        if (StringUtils.hasText(e.status)) db.status = e.status;
        if (e.remark != null) db.remark = e.remark;
        types.save(db);
    }

    @Transactional
    public void deleteTypes(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) {
            SysDictTypeEntity t = getType(id);
            data.deleteByDictType(t.dictType);
            types.deleteById(id);
        }
    }

    public TableDataInfo<SysDictDataEntity> pageData(String dictType, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<SysDictDataEntity> p = data.search(n(dictType), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(p.getContent(), p.getTotalElements());
    }

    public List<SysDictDataEntity> listData(String dictType) {
        if (!StringUtils.hasText(dictType)) return List.of();
        return data.findByDictTypeOrderBySortAscIdAsc(dictType);
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }

    public SysDictDataEntity getData(Long id) {
        return data.findById(id).orElseThrow(() -> new ServiceException("字典数据不存在"));
    }

    @Transactional
    public void addData(SysDictDataEntity e) {
        if (!StringUtils.hasText(e.dictType) || !StringUtils.hasText(e.dictLabel) || !StringUtils.hasText(e.dictValue)) {
            throw new ServiceException("类型/标签/值必填");
        }
        if (types.findByDictType(e.dictType).isEmpty()) throw new ServiceException("字典类型不存在");
        // 同一字典类型下 dictValue 不允许重复，否则前端按值反查标签会产生歧义
        if (data.findByDictTypeOrderBySortAscIdAsc(e.dictType).stream().anyMatch(d -> e.dictValue.equals(d.dictValue))) {
            throw new ServiceException("该字典类型下已存在相同的键值「" + e.dictValue + "」");
        }
        if (e.sort == null) e.sort = 0;
        if (!StringUtils.hasText(e.status)) e.status = Constants.NORMAL;
        e.createTime = Instant.now();
        try { e.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        data.save(e);
    }

    @Transactional
    public void updateData(SysDictDataEntity e) {
        if (e.id == null) throw new ServiceException("id 必填");
        SysDictDataEntity db = getData(e.id);
        if (StringUtils.hasText(e.dictLabel)) db.dictLabel = e.dictLabel;
        if (StringUtils.hasText(e.dictValue)) db.dictValue = e.dictValue;
        if (e.sort != null) db.sort = e.sort;
        if (StringUtils.hasText(e.status)) db.status = e.status;
        if (e.remark != null) db.remark = e.remark;
        data.save(db);
    }

    @Transactional
    public void deleteData(Long[] ids) {
        if (ids == null) return;
        for (Long id : ids) data.deleteById(id);
    }
}
