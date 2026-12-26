package com.workbench.ai.tools;

import com.workbench.ai.ToolTracer;
import com.workbench.infra.ai.AiSkillEntity;
import com.workbench.infra.ai.AiSkillJpa;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

import java.util.List;

/**
 * AI Skills 按需加载工具 —— 主对话的能力扩展点。
 * System Prompt 只注入启用 Skill 的目录（name + description），
 * 模型判断需要时经 load_skill 拉取完整正文，节省常驻上下文。
 */
public class SkillTools {

    private final AiSkillJpa skills;
    private final ToolTracer tracer;

    public SkillTools(AiSkillJpa skills, ToolTracer tracer) {
        this.skills = skills;
        this.tracer = tracer;
    }

    /** 启用的技能目录（system prompt 已含，此工具兜底给模型主动查询） */
    @Tool(description = "列出当前可用的技能（skill）目录：名称与用途说明。需要扩展能力时先查这里")
    public String listSkills() {
        List<AiSkillEntity> all = skills.findByEnabledTrueOrderBySortOrderAscIdAsc();
        StringBuilder sb = new StringBuilder();
        for (AiSkillEntity s : all) {
            if (!Boolean.TRUE.equals(s.autoTrigger)) continue;
            sb.append("- ").append(s.name).append("：").append(s.description).append('\n');
        }
        if (sb.length() == 0) return "（当前没有可用技能）";
        return sb.toString();
    }

    @Tool(description = "加载指定技能的完整 Markdown 正文。当用户的问题命中技能目录中某个 skill 的用途时调用，把其方法论/清单/模板应用到回答")
    public String loadSkill(
            @ToolParam(description = "技能名称，见 listSkills 目录") String name) {
        return tracer.run("load_skill", "加载技能 " + name, () -> {
            AiSkillEntity s = skills.findByName(name == null ? "" : name.trim()).orElse(null);
            if (s == null) return "（技能不存在: " + name + "）";
            if (!Boolean.TRUE.equals(s.enabled)) return "（技能已停用: " + name + "）";
            return s.content;
        });
    }
}
