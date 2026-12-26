package com.workbench.api.kb;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Spring AI Skill 加载工具（对齐 personal-work SkillLoaderTool）：
 * 按名称返回启用且自动触发的 Skill 完整正文。工具方法不抛异常，失败给出友好文本让模型降级。
 */
@Component
public class KbSkillLoaderTool {

    private static final Logger log = LoggerFactory.getLogger(KbSkillLoaderTool.class);

    private final KbSkillRegistry skillRegistry;

    public KbSkillLoaderTool(KbSkillRegistry skillRegistry) {
        this.skillRegistry = skillRegistry;
    }

    @Tool(name = "load_skill", description = """
            按名称加载一个参与主对话自动触发的 AI Skill,返回其完整说明。仅当用户任务命中 System Prompt 中 Skill 目录描述的用途时调用;
            普通问答不要调用,同一轮不要重复加载同一 Skill。""")
    public String loadSkill(
            @ToolParam(description = "Skill 名称，必须与可用 Skill 目录中的 name 完全一致", required = true) String skillName) {
        try {
            if (!StringUtils.hasText(skillName)) {
                return "请提供有效的 Skill 名称。";
            }
            String name = skillName.trim();
            return skillRegistry.findAutoEnabled(name)
                    .map(skill -> {
                        log.info("AI 加载 Skill: {}", skill.name);
                        return skill.content;
                    })
                    .orElseGet(() -> "Skill「" + name
                            + "」不存在、已停用或仅供功能按钮调用，无法在主对话加载。请按常规方式回答，不要假装已加载。");
        } catch (Exception e) {
            log.warn("加载 Skill 异常: {}", e.getMessage());
            return "Skill 暂时无法加载，请按常规方式回答或稍后重试。";
        }
    }
}
