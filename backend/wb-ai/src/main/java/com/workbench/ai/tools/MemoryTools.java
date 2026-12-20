package com.workbench.ai.tools;

import com.workbench.ai.ToolTracer;
import com.workbench.domain.memory.MemoryReader;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

/**
 * 场景记忆只读工具 —— agent 的「眼睛」。每次调用经 ToolTracer：
 * 过程事件推给前端 + 落库 tool_invocations。
 */
public class MemoryTools {

    private final MemoryReader memory;
    private final String sceneId;
    private final ToolTracer tracer;

    public MemoryTools(MemoryReader memory, String sceneId, ToolTracer tracer) {
        this.memory = memory;
        this.sceneId = sceneId;
        this.tracer = tracer;
    }

    @Tool(description = "读当前场景的身份卡：我是谁、职责、能碰什么、收尾规矩。开场默认信息，不用主动调")
    public String readIdentity() {
        return tracer.run("read_identity", "读取身份卡",
                () -> memory.readText(sceneId + "/身份卡.md").orElse("（身份卡不存在）"));
    }

    @Tool(description = "读当前场景的项目信息：§〇 当前交接（干到哪/下一步/卡点）与各节资产索引。回答进度类问题前先读")
    public String readProjectInfo() {
        return tracer.run("read_project_info", "读取项目信息",
                () -> memory.readText(sceneId + "/项目信息.md").orElse("（项目信息不存在）"));
    }

    @Tool(description = "按相对路径读场景记忆目录下的文件（如 项目记忆/xxx.md、_文件索引.md）。只读本场景目录")
    public String readMemoryFile(
            @ToolParam(description = "相对场景记忆目录的路径，例如 项目记忆/2026-12/笔记.md") String relPath) {
        return tracer.run("read_memory_file", "读记忆文件 " + relPath,
                () -> memory.readText(sceneId + "/" + relPath)
                        .orElse("（文件不存在或不可读: " + relPath + "）"));
    }
}
