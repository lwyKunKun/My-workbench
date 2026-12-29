package com.workbench.api.bookmark;

/** 网页标题/描述/图标自动抓取结果：抓取失败时 fetchOk=false 并附带友好说明，不抛异常打断用户操作。 */
public record BookmarkPreviewVo(
        String title,
        String description,
        String favicon,
        boolean fetchOk,
        String message
) {
}
