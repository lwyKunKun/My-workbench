package com.workbench.ai.tools;

import com.workbench.domain.memory.MemoryReader;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

/**
 * 场景记忆只读工具（阶段 2）—— agent 的「眼睛」。
 * 写类工具阶段 3 才开放，且必须先过权限门。
 */
public class MemoryTools {

    private final MemoryReader memory;
    private final String sceneId;

    public MemoryTools(MemoryReader memory, String sceneId) {
        this.memory = memory;
        this.sceneId = sceneId;
    }

    @Tool(description = "读当前场景的身份卡：我是谁、职责、能碰什么、收尾规矩。开场默认信息，不用主动调")
    public String readIdentity() {
        return memory.readText(sceneId + "/身份卡.md").orElse("（身份卡不存在）");
    }

    @Tool(description = "读当前场景的项目信息：§〇 当前交接（干到哪/下一步/卡点）与各节资产索引。回答进度类问题前先读")
    public String readProjectInfo() {
        return memory.readText(sceneId + "/项目信息.md").orElse("（项目信息不存在）");
    }

    @Tool(description = "按相对路径读场景记忆目录下的文件（如 项目记忆/xxx.md、_文件索引.md）。只读本场景目录")
    public String readMemoryFile(
            @ToolParam(description = "相对场景记忆目录的路径，例如 项目记忆/2026-12/笔记.md") String relPath) {
        return memory.readText(sceneId + "/" + relPath)
                .orElse("（文件不存在或不可读: " + relPath + "）");
    }
}
