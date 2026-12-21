package com.workbench.api.admin;

import java.util.ArrayList;
import java.util.List;

/** 动态路由 VO（对齐若依 / personal-work）。 */
public class RouterVo {
    public String name;
    public String path;
    public boolean hidden;
    public String redirect;
    public String component;
    public String query;
    public Boolean alwaysShow;
    public MetaVo meta;
    public List<RouterVo> children = new ArrayList<>();

    public static class MetaVo {
        public String title;
        public String icon;
        public boolean noCache;
        public String link;
        public MetaVo() {}
        public MetaVo(String title, String icon, boolean noCache) {
            this.title = title; this.icon = icon; this.noCache = noCache;
        }
    }
}
