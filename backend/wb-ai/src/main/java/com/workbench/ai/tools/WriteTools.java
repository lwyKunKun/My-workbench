package com.workbench.ai.tools;

import com.workbench.application.authority.AuthorityService;
import com.workbench.application.dispatch.DispatchService;
import com.workbench.application.idea.IdeasService;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

/**
 * 写类工具（阶段 3）—— 全部过闸：
 *   写记忆 → 修改权分档（D 直写留痕 / B·A 人批准 / 其余拒绝）
 *   派单   → 负载闸 + 台账
 *   记想法 → 直接入库
 */
public class WriteTools {

    private final AuthorityService authority;
    private final DispatchService dispatch;
    private final IdeasService ideas;
    private final String sessionId;
    private final String sceneId;
    private final boolean admin;
    private final Long userId;   // 当前会话归属的用户（想法/行为记到他名下）

    public WriteTools(AuthorityService authority, DispatchService dispatch,
                      IdeasService ideas, String sessionId, String sceneId,
                      boolean admin, Long userId) {
        this.authority = authority;
        this.dispatch = dispatch;
        this.ideas = ideas;
        this.sessionId = sessionId;
        this.sceneId = sceneId;
        this.admin = admin;
        this.userId = userId;
    }

    @Tool(description = "写记忆文件（唯一写通道）。relPath 相对记忆仓库根，必须以当前场景名开头（如 invest/项目记忆/x.md）；"
            + "共享板（_待办.md 等）需要主人批准；别人的地盘和规则文件会被拒绝。返回结果里写明执行/待批/拒绝")
    public String writeMemoryFile(
            @ToolParam(description = "相对记忆仓库根的路径，必须以当前场景 id 开头") String relPath,
            @ToolParam(description = "要写入的完整文本内容（Markdown）") String content) {
        if (!admin) {
            // 记忆仓库是机主的共享资产：普通账号的会话不开写通道
            return "⛔ 写入仅对管理员账号开放（当前会话是普通账号）。请把要写的内容口头告诉管理员，或改用 addIdea 记下";
        }
        AuthorityService.WriteOutcome out = authority.requestWrite(sessionId, sceneId, relPath, content);
        return out.message();
    }

    @Tool(description = "给另一个场景派单（跨场景协作的唯一正道）。先想清楚：这件事真的该对方做吗？"
            + "正文按「①现象 ②照哪做 ③怎么验 ④回执要求」四段写。系统繁忙时负载闸会拒绝")
    public String createDispatch(
            @ToolParam(description = "目标场景 id，如 command / work / invest") String toScene,
            @ToolParam(description = "一句话主题") String topic,
            @ToolParam(description = "完整派单正文") String body) {
        try {
            var order = dispatch.create(sceneId, toScene, topic, body, "派单");
            return "✓ 派单已入台账（hash " + order.hash() + "，给 " + toScene
                    + "）。对方面板可见；等回执，别催";
        } catch (IllegalStateException e) {
            return e.getMessage();
        }
    }

    @Tool(description = "把零散想法记进想法库（不用判断归属，先存下来）")
    public String addIdea(
            @ToolParam(description = "想法内容，一句话") String text,
            @ToolParam(description = "标签（逗号分隔，可空）") String tags) {
        var idea = ideas.add(userId, text, tags);
        return "✓ 想法已记（#" + idea.id() + "）";
    }
}
