package com.workbench.domain.authority;

/**
 * 分档判定结果（旧系统 check() 的返回语义）。
 */
public record Authority(
        String tier,          // A / B / D / E / C
        boolean allowed,      // 最终能否写（B 档 allowed=true 但需要批准）
        boolean needApproval, // 是否需要人批准
        String reason         // 判定说明
) {
    public static Authority allowDirect(String reason) {
        return new Authority("D", true, false, reason);
    }

    public static Authority needApproval(String tier, String reason) {
        return new Authority(tier, true, true, reason);
    }

    public static Authority deny(String tier, String reason) {
        return new Authority(tier, false, false, reason);
    }
}
