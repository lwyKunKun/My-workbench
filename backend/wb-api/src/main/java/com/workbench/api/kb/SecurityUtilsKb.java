package com.workbench.api.kb;

/** KB 包内的登录工具（复用 admin SecurityUtils 语义，避免跨包循环引用）。 */
final class SecurityUtilsKb {

    private SecurityUtilsKb() {}

    static void login() {
        com.workbench.api.admin.SecurityUtils.getLoginUser();
    }

    static String username() {
        return com.workbench.api.admin.SecurityUtils.getLoginUser().getUsername();
    }
}
