package com.workbench.application.category;

import com.workbench.domain.category.Category;
import com.workbench.domain.category.CategoryRepository;
import com.workbench.domain.scene.Scene;
import com.workbench.domain.scene.SceneRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * 分类管理（菜单树的「枝」）：
 *   注册表（categories 表）+ 场景 category 字段派生兜底（手改数据也不丢）。
 *   建空分类 → 场景移入 → 空分类可删。
 */
@Service
public class CategoriesService {

    public record CategoryInfo(Long id, String name, int sortOrder, int sceneCount, boolean registered) {
    }

    private final CategoryRepository categories;
    private final SceneRepository scenes;

    public CategoriesService(CategoryRepository categories, SceneRepository scenes) {
        this.categories = categories;
        this.scenes = scenes;
    }

    /** 全部分类（注册表 ∪ 场景派生），带场景数。 */
    public List<CategoryInfo> list() {
        Map<String, CategoryInfo> m = new LinkedHashMap<>();
        for (Category c : categories.findAll()) {
            m.put(c.name(), new CategoryInfo(c.id(), c.name(), c.sortOrder(), 0, true));
        }
        for (Scene s : scenes.findAll()) {
            String name = s.category() == null || s.category().isBlank() ? "未分类" : s.category();
            CategoryInfo info = m.get(name);
            if (info == null) {
                m.put(name, new CategoryInfo(null, name, 999, 0, false));
                info = m.get(name);
            }
            m.put(name, new CategoryInfo(info.id(), info.name(), info.sortOrder(),
                    info.sceneCount() + 1, info.registered()));
        }
        return new ArrayList<>(m.values().stream()
                .sorted((a, b) -> Integer.compare(a.sortOrder(), b.sortOrder()))
                .toList());
    }

    public Category create(String name) {
        String n = normalize(name);
        if (categories.findByName(n).isPresent()) {
            throw new IllegalStateException("分类「" + n + "」已经存在");
        }
        int max = categories.findAll().stream()
                .mapToInt(Category::sortOrder).max().orElse(0);
        return categories.save(new Category(null, n, max + 10, Instant.now()));
    }

    public Category rename(Long id, String name) {
        Category c = categories.findById(id)
                .orElseThrow(() -> new NoSuchElementException("分类不存在"));
        String n = normalize(name);
        // 重命名：注册表改名 + 该分类下场景的 category 字段同步
        categories.findByName(n).filter(other -> !other.id().equals(id))
                .ifPresent(x -> { throw new IllegalStateException("分类「" + n + "」已经存在"); });
        String old = c.name();
        categories.save(new Category(c.id(), n, c.sortOrder(), c.createdAt()));
        for (Scene s : scenes.findAll()) {
            if (old.equals(s.category())) {
                scenes.save(new Scene(s.id(), s.name(), s.icon(), n, s.duty(), s.description(),
                        s.cols(), s.sortOrder(), s.skills(), s.projectRoot(),
                        s.createdAt(), Instant.now()));
            }
        }
        return c;
    }

    /**
     * 删除分类：下面挂着的场景移到「未分类」，场景本身不删（对齐旧系统语义）。
     */
    public void delete(Long id) {
        Category c = categories.findById(id)
                .orElseThrow(() -> new NoSuchElementException("分类不存在"));
        for (Scene s : scenes.findAll()) {
            if (c.name().equals(s.category())) {
                scenes.save(new Scene(s.id(), s.name(), s.icon(), "未分类", s.duty(),
                        s.description(), s.cols(), s.sortOrder(), s.skills(),
                        s.projectRoot(), s.createdAt(), Instant.now()));
            }
        }
        categories.delete(id);
    }

    /** 把场景移入某分类（分类不存在时自动注册）。 */
    public void moveScene(String sceneId, String categoryName) {
        Scene s = scenes.findById(sceneId)
                .orElseThrow(() -> new NoSuchElementException("场景不存在: " + sceneId));
        String n = normalize(categoryName);
        if (categories.findByName(n).isEmpty()) {
            int max = categories.findAll().stream()
                    .mapToInt(Category::sortOrder).max().orElse(0);
            categories.save(new Category(null, n, max + 10, Instant.now()));
        }
        scenes.save(new Scene(s.id(), s.name(), s.icon(), n, s.duty(), s.description(),
                s.cols(), s.sortOrder(), s.skills(), s.projectRoot(),
                s.createdAt(), Instant.now()));
    }

    private static String normalize(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("分类名必填");
        }
        return name.trim();
    }
}
