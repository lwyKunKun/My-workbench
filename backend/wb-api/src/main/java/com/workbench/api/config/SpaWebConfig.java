package com.workbench.api.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * 生产形态：后端直接托管前端构建产物（frontend/dist），单端口部署。
 * SPA fallback：非 /api 且非文件的路径一律回 index.html（前端路由刷新不 404）。
 * 开发模式不受影响——vite dev server 的 /api 代理照旧。
 */
@Configuration
public class SpaWebConfig implements WebMvcConfigurer {

    private static final String DIST = "file:frontend/dist/";

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations(DIST)
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        // 根路径与目录路径：resourcePath 为空串时 createRelative 返回目录本身，
                        // 目录 exists=true 但无法渲染 → 必须显式回 index.html
                        if (resourcePath.isEmpty() || resourcePath.endsWith("/")) {
                            return readableIndex(location);
                        }
                        Resource requested = location.createRelative(resourcePath);
                        if (requested.exists() && requested.isReadable()
                                && !requested.getFile().isDirectory()) {
                            return requested;
                        }
                        // API 与文档路径不回退，保持 404 语义
                        if (resourcePath.startsWith("api/") || resourcePath.startsWith("v3/")
                                || resourcePath.startsWith("docs")) {
                            return null;
                        }
                        return readableIndex(location);
                    }

                    /** dist 不存在（如开发模式只跑 5173）时优雅回 404，不抛 FileNotFoundException 500 */
                    private Resource readableIndex(Resource location) throws IOException {
                        Resource index = location.createRelative("index.html");
                        return index.exists() && index.isReadable() ? index : null;
                    }
                });
    }
}
