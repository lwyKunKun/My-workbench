package com.workbench.api.life;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 阅读书架返回给前端的完整书目（percent 为显式字段，保证序列化一定返回）。
 */
public record BookVo(
        Integer id,
        String title,
        String author,
        String status,
        Integer totalPage,
        Integer currentPage,
        Integer percent,
        LocalDate startDate,
        LocalDate endDate,
        String cover,
        List<String> tags,
        String sourcePath,
        Instant updateTime
) {}
