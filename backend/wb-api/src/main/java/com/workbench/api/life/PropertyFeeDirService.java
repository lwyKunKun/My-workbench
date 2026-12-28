package com.workbench.api.life;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.life.PropertyFeeDirEntity;
import com.workbench.infra.life.PropertyFeeDirJpa;
import com.workbench.infra.sys.SysOssJpa;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.List;

/**
 * 物业费空文件夹登记（OSS 无真实目录概念）：
 * 空目录落 pw_property_fee_dir 表展示；上传后目录由对象键自然推导；
 * 删除仅删登记，且要求目录内没有任何文件（防误删）。
 */
@Service
public class PropertyFeeDirService {

    /** 与物业费页 OSS 前缀保持一致 */
    public static final String OSS_PREFIX = "物业费/";
    /** 相对路径最多 4 段（如 2026/水费/季度/1月） */
    private static final int MAX_SEGMENTS = 4;

    private final PropertyFeeDirJpa dirs;
    private final SysOssJpa oss;

    public PropertyFeeDirService(PropertyFeeDirJpa dirs, SysOssJpa oss) {
        this.dirs = dirs;
        this.oss = oss;
    }

    /** 全部已登记的空文件夹相对路径（升序） */
    public List<String> list() {
        return dirs.findAllByOrderByDirPathAsc().stream().map(d -> d.dirPath).toList();
    }

    /** 新建空文件夹：幂等（已存在直接返回） */
    public synchronized void create(String dir) {
        String clean = validate(dir);
        if (dirs.findByDirPath(clean).isPresent()) return;
        PropertyFeeDirEntity e = new PropertyFeeDirEntity();
        e.dirPath = clean;
        e.createTime = Instant.now();
        dirs.save(e);
    }

    /** 删除空文件夹：目录内有文件时拒绝 */
    public void delete(String dir) {
        String clean = validate(dir);
        PropertyFeeDirEntity e = dirs.findByDirPath(clean)
                .orElseThrow(() -> new ServiceException("文件夹不存在或已由文件自动生成，无需删除"));
        long files = oss.countByFileNameStartingWith(OSS_PREFIX + clean + "/");
        if (files > 0) {
            throw new ServiceException("文件夹内还有 " + files + " 个文件，请先删除文件");
        }
        dirs.delete(e);
    }

    /** 校验并规范化相对路径：去首尾斜杠，逐段拒绝空段 / . / .. 与非法字符 */
    private String validate(String dir) {
        String d = dir == null ? "" : dir.trim().replace('\\', '/');
        while (d.startsWith("/")) d = d.substring(1);
        while (d.endsWith("/")) d = d.substring(0, d.length() - 1);
        if (!StringUtils.hasText(d)) throw new ServiceException("文件夹名称不能为空");
        String[] segs = d.split("/");
        if (segs.length > MAX_SEGMENTS) throw new ServiceException("文件夹层级最多 " + MAX_SEGMENTS + " 级");
        for (String seg : segs) {
            if (seg.isBlank() || seg.equals(".") || seg.equals("..")) {
                throw new ServiceException("文件夹名称包含非法目录段");
            }
            if (!seg.matches("[\\u4e00-\\u9fa5A-Za-z0-9._\\-]+")) {
                throw new ServiceException("文件夹名称仅支持中文、字母、数字、点、下划线与中划线：" + seg);
            }
        }
        return d;
    }
}
