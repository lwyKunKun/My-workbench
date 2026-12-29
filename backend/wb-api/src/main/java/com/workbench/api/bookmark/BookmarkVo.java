package com.workbench.api.bookmark;

import java.util.List;

/**
 * 网页收藏视图对象。
 * title / description 始终为原文；translatedTitle / translatedDescription 为中文译名，展示在对应原文下方。
 */
public record BookmarkVo(
        Integer id,
        Integer categoryId,
        String categoryName,
        String title,
        String translatedTitle,
        String url,
        String domain,
        String favicon,
        String description,
        String translatedDescription,
        List<String> tags,
        Boolean pinned,
        Integer openCount,
        String lastOpenTime,
        String createTime,
        String updateTime
) {
}
