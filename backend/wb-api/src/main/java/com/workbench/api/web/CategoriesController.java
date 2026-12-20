package com.workbench.api.web;

import com.workbench.application.category.CategoriesService;
import com.workbench.application.category.CategoriesService.CategoryInfo;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** 分类管理 API（菜单树的「枝」）。 */
@RestController
public class CategoriesController {

    private final CategoriesService categories;

    public CategoriesController(CategoriesService categories) {
        this.categories = categories;
    }

    @GetMapping("/api/categories")
    public List<CategoryInfo> list() {
        return categories.list();
    }

    @PostMapping("/api/categories")
    public CategoryInfo create(@RequestBody Map<String, String> body) {
        var c = categories.create(body.getOrDefault("name", ""));
        return new CategoryInfo(c.id(), c.name(), c.sortOrder(), 0, true);
    }

    @PostMapping("/api/categories/{id}/rename")
    public Map<String, Object> rename(@PathVariable Long id, @RequestBody Map<String, String> body) {
        categories.rename(id, body.getOrDefault("name", ""));
        return Map.of("renamed", true);
    }

    @DeleteMapping("/api/categories/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        categories.delete(id);
        return Map.of("deleted", id);
    }

    /** 场景移入分类。 */
    @PutMapping("/api/scenes/{id}/category")
    public Map<String, Object> move(@PathVariable String id, @RequestBody Map<String, String> body) {
        categories.moveScene(id, body.getOrDefault("category", ""));
        return Map.of("moved", id, "category", body.getOrDefault("category", ""));
    }
}
