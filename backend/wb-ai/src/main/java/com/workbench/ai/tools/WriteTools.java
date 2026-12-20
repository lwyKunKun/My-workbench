package com.workbench.ai.tools;

import com.workbench.ai.ToolTracer;
import com.workbench.application.authority.AuthorityService;
import com.workbench.application.dispatch.DispatchService;
import com.workbench.application.idea.IdeasService;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.memory.MemoryWriter;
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
    private final MemoryReader memory;
    private final com.workbench.domain.memory.MemoryWriter writer;
    private final ToolTracer tracer;
    private final String sessionId;
    private final String sceneId;
    private final boolean admin;
    private final Long userId;   // 当前会话归属的用户（想法/行为记到他名下）

    public WriteTools(AuthorityService authority, DispatchService dispatch,
                      IdeasService ideas, MemoryReader memory,
                      com.workbench.domain.memory.MemoryWriter writer,
                      ToolTracer tracer, String sessionId, String sceneId,
                      boolean admin, Long userId) {
        this.authority = authority;
        this.dispatch = dispatch;
        this.ideas = ideas;
        this.memory = memory;
        this.writer = writer;
        this.tracer = tracer;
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
            return tracer.run("write_memory_file", "写记忆（被拒）",
                    () -> "⛔ 写入仅对管理员账号开放（当前会话是普通账号）。请把要写的内容口头告诉管理员，或改用 addIdea 记下");
        }
        return tracer.run("write_memory_file", "写记忆 " + relPath,
                () -> authority.requestWrite(sessionId, sceneId, relPath, content).message());
    }

    @Tool(description = "给另一个场景派单（跨场景协作的唯一正道）。先想清楚：这件事真的该对方做吗？"
            + "正文按「①现象 ②照哪做 ③怎么验 ④回执要求」四段写。系统繁忙时负载闸会拒绝")
    public String createDispatch(
            @ToolParam(description = "目标场景 id，如 command / work / invest") String toScene,
            @ToolParam(description = "一句话主题") String topic,
            @ToolParam(description = "完整派单正文") String body) {
        return tracer.run("create_dispatch", "派单给 " + toScene, () -> {
            try {
                var order = dispatch.create(sceneId, toScene, topic, body, "派单");
                return "✓ 派单已入台账（hash " + order.hash() + "，给 " + toScene
                        + "）。对方面板可见；等回执，别催";
            } catch (IllegalStateException e) {
                return e.getMessage();
            }
        });
    }

    @Tool(description = "把零散想法记进想法库（不用判断归属，先存下来）")
    public String addIdea(
            @ToolParam(description = "想法内容，一句话") String text,
            @ToolParam(description = "标签（逗号分隔，可空）") String tags) {
        return tracer.run("add_idea", "记想法", () -> {
            var idea = ideas.add(userId, text, tags);
            return "✓ 想法已记（#" + idea.id() + "）";
        });
    }

    @Tool(description = "给想法库某条想法追加一轮「接着聊」记录（主人这轮说的话 + 你的回复要点）。"
            + "在零散想法场景里延续某条想法的讨论时调用，便于详情里回看多轮。")
    public String appendIdeaRound(
            @ToolParam(description = "想法 ID，如 10") long ideaId,
            @ToolParam(description = "主人这轮说的话（要点即可）") String userText,
            @ToolParam(description = "你这轮回复的要点（可空）") String aiText) {
        return tracer.run("append_idea_round", "接着聊 #" + ideaId, () -> {
            var idea = ideas.appendRound(ideaId, userText, aiText, userId, admin);
            int n = idea.rounds() == null ? 0 : idea.rounds().size();
            return "✓ 已记第 " + n + " 轮（想法 #" + idea.id() + "）";
        });
    }

    @Tool(description = "给想法库某条写/更新 AI 建议（交卷用）。")
    public String setIdeaAdvice(
            @ToolParam(description = "想法 ID") long ideaId,
            @ToolParam(description = "建议正文") String advice) {
        return tracer.run("set_idea_advice", "写建议 #" + ideaId, () -> {
            var idea = ideas.setAdvice(ideaId, advice, userId, admin);
            return "✓ 建议已写入想法 #" + idea.id();
        });
    }

    @Tool(description = "刷新本场景 项目信息.md 的 §〇 当前交接。干完活后调用：newHandoff 写事实"
            + "（干到哪/下一步/卡点，多条用 1.2.3 分点，一事实一行，总长 ≤10 行）。不写情绪、不写形容词")
    public String refreshHandoff(
            @ToolParam(description = "新的 §〇 交接正文（不含「## §〇」标题行本身）") String newHandoff) {
        if (!admin) {
            return "⛔ 交接刷新仅对管理员账号开放";
        }
        return tracer.run("refresh_handoff", "刷新 §〇 当前交接", () -> {
            String md = memory.readText(sceneId + "/项目信息.md").orElse(null);
            if (md == null) {
                return "（项目信息.md 不存在，无法刷新）";
            }
            writer.writeText(sceneId + "/项目信息.md", replaceSec0(md, newHandoff));
            return "✓ §〇 当前交接已刷新";
        });
    }

    /** 把 项目信息.md 里 §〇 小节替换为 newHandoff（保留标题行，到下一个 ## 为止）。 */
    static String replaceSec0(String md, String newHandoff) {
        String section = "## §〇 当前交接\n\n" + newHandoff.trim() + "\n";
        boolean inSec0 = false;
        var out = new StringBuilder();
        for (String line : md.split("\n", -1)) {
            if (line.startsWith("## ")) {
                if (line.startsWith("## §〇")) { inSec0 = true; out.append(section); continue; }
                if (inSec0) { inSec0 = false; out.append(line).append('\n'); continue; }
            }
            if (!inSec0) out.append(line).append('\n');
        }
        return out.toString();
    }
}
