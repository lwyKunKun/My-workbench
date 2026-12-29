package com.workbench.api.bookmark;

import java.util.List;

/**
 * AI 整理建议（纯建议不写库）。
 * title / description = 原文（始终保留）；translatedTitle / translatedDescription = 中文译名（展示在原文下方）。
 */
public record BookmarkAiSuggestVo(
        String title,
        String translatedTitle,
        Integer categoryId,
        String categoryName,
        boolean isNewCategory,
        List<String> tags,
        String description,
        String translatedDescription,
        String modelName
) {
}
