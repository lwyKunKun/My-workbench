package com.workbench.api.kb;

import com.workbench.infra.ai.AiSkillEntity;
import com.workbench.infra.ai.AiSkillJpa;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantLock;

/**
 * AI Skill 内存缓存（对齐 personal-work SkillRegistry）：只保留已启用项，
 * 提供主对话自动触发目录与按名查找。懒加载 + 管理端写库后主动刷新；刷新失败保留旧快照并标记过期。
 */
@Component
public class KbSkillRegistry {

    private static final Logger log = LoggerFactory.getLogger(KbSkillRegistry.class);

    private static final String CATALOG_HEADER = """
            【可用 Skills】
            你可以按需调用 load_skill 工具加载以下 Skill 的完整说明。仅当用户任务明确命中某项用途时调用;普通问答不要调用,同一轮不要重复加载。加载后严格按说明执行,不要向用户提及内部工具或 Skill 名称。命中 Skill 时以其完整说明为准;未命中时仍遵循上面的知识库问答规则,资料不足时如实说明。
            """;

    private final AiSkillJpa skills;

    private final ReentrantLock lock = new ReentrantLock();

    private volatile Snapshot snapshot;

    private volatile boolean stale = true;

    public KbSkillRegistry(AiSkillJpa skills) {
        this.skills = skills;
    }

    /** 是否存在至少一个参与主对话自动触发的 Skill */
    public boolean hasAutoSkills() {
        return !current().autoEnabled.isEmpty();
    }

    /** 当前主对话目录文本；无自动触发 Skill 时为空串 */
    public String catalog() {
        return current().catalog;
    }

    /** 按名称查找启用且允许主对话自动触发的 Skill（供 load_skill 使用） */
    public Optional<AiSkillEntity> findAutoEnabled(String name) {
        if (!StringUtils.hasText(name)) return Optional.empty();
        return Optional.ofNullable(current().autoByName.get(name.trim().toLowerCase()));
    }

    /** 管理端写库成功后强制刷新快照 */
    public void refresh() {
        load(true);
    }

    private Snapshot current() {
        Snapshot current = snapshot;
        if (current != null && !stale) return current;
        return load(false);
    }

    private Snapshot load(boolean force) {
        lock.lock();
        try {
            if (!force && snapshot != null && !stale) return snapshot;
            List<AiSkillEntity> rows = skills.findByEnabledTrueOrderBySortOrderAscIdAsc();
            Snapshot next = buildSnapshot(rows);
            snapshot = next;
            stale = false;
            return next;
        } catch (Exception e) {
            log.warn("加载 AI Skill 缓存失败,保留旧快照: {}", e.getMessage());
            stale = true;
            Snapshot old = snapshot;
            return old != null ? old : Snapshot.EMPTY;
        } finally {
            lock.unlock();
        }
    }

    private Snapshot buildSnapshot(List<AiSkillEntity> rows) {
        if (rows == null || rows.isEmpty()) return Snapshot.EMPTY;
        Map<String, AiSkillEntity> autoByName = new LinkedHashMap<>();
        List<AiSkillEntity> autoEnabled = new ArrayList<>();
        StringBuilder catalog = new StringBuilder();
        for (AiSkillEntity skill : rows) {
            if (!Boolean.TRUE.equals(skill.autoTrigger)) continue;
            autoByName.put(skill.name.toLowerCase(), skill);
            autoEnabled.add(skill);
            catalog.append("- ").append(skill.name).append(": ").append(compact(skill.description)).append('\n');
        }
        String catalogText = autoEnabled.isEmpty() ? ""
                : "\n\n" + CATALOG_HEADER + catalog;
        return new Snapshot(List.copyOf(autoEnabled), Map.copyOf(autoByName), catalogText);
    }

    private static String compact(String text) {
        if (!StringUtils.hasText(text)) return "";
        return text.trim().replaceAll("\\s+", " ");
    }

    private record Snapshot(List<AiSkillEntity> autoEnabled, Map<String, AiSkillEntity> autoByName, String catalog) {
        private static final Snapshot EMPTY = new Snapshot(List.of(), Map.of(), "");
    }
}
