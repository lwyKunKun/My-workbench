package com.workbench.domain.authority;

import java.time.Instant;

/**
 * 写权限申请 —— 人机共批的核心单据。
 * agent 发起写 → 判档 → B/A 档生成申请 → 人决定 → 后端执行/拒绝。
 */
public record PermissionRequest(
        String id,
        String sessionId,
        String sceneId,
        String toolName,
        String argsJson,
        String relPath,
        String tier,          // A 规则文件 / B 共享板 / C 仓库外或工具区 / E 别人地盘
        String reason,
        String status,        // pending / approved / denied / expired
        Instant decidedAt,
        Instant createdAt
) {
}
