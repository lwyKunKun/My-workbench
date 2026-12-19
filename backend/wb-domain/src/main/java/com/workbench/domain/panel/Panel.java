package com.workbench.domain.panel;

/**
 * 面板 —— 场景网格里的一格。字段与旧系统 scenarios/*.json 的 panels[] 对齐。
 *
 * configJson 保留导入时的完整面板配置（url/sessionId 等原样存 jsonb），
 * 前端按 type 分发给对应的渲染器，未实现的类型显示占位卡。
 */
public record Panel(
        Long id,
        String sceneId,
        String panelKey,     // 旧 json 的 panel id，如 "invest-palantir"
        String title,
        String sub,
        String type,         // identity / memory / indexmap / harness / embed / ...
        Integer col,         // 网格起点列（1 起）
        Integer row,         // 网格起点行（1 起）
        Integer w,           // 跨列数
        Integer h,           // 跨行数
        String configJson,   // 完整配置（jsonb）
        Integer sortOrder
) {
}
