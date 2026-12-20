package com.workbench.domain.category;

import java.time.Instant;

/** 分类（菜单树的「枝」）—— 独立注册表：可先建空分类，再把场景移进去。 */
public record Category(
        Long id,
        String name,
        int sortOrder,
        Instant createdAt
) {
}
