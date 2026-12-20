package com.workbench.domain.scene;

import java.time.Instant;
import java.util.List;

/**
 * 场景（角色）—— 工作台的第一概念：一个场景 = 一个角色 = 一间工作室。
 *
 * 对应旧系统 scenarios/*.json 的顶层字段，字段含义保持一致，
 * 便于导入脚本与旧数据对账。skills 显示在场景头的胶囊标签里。
 */
public record Scene(
        String id,          // 稳定标识，如 "invest"
        String name,        // 显示名，如 "投资"
        String icon,        // emoji 图标
        String category,    // 分类（角色卡片目录的分组）
        String duty,        // 一句话职责
        String description, // 详细描述
        int cols,           // 面板网格列数
        int sortOrder,      // 排序
        List<String> skills,// 技能胶囊（场景头右侧）
        String projectRoot, // 绑定的真实磁盘目录（项目目录面板用，可空）
        Instant createdAt,
        Instant updatedAt
) {
    /** 最小可用的场景（测试/新建用）。 */
    public static Scene of(String id, String name, String icon, String category, String duty, int cols) {
        Instant now = Instant.now();
        return new Scene(id, name, icon, category, duty, duty, cols, 0, List.of(), null, now, now);
    }
}
