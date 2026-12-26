package com.workbench.ai;

import com.workbench.ai.tools.MemoryTools;
import com.workbench.ai.tools.SkillTools;
import com.workbench.ai.tools.ProjectTools;
import com.workbench.ai.tools.TaskTools;
import com.workbench.ai.tools.WriteTools;
import com.workbench.application.authority.AuthorityService;
import com.workbench.application.dispatch.DispatchService;
import com.workbench.application.idea.IdeasService;
import com.workbench.application.projectfs.ProjectFsService;
import com.workbench.domain.chat.ChatMessage;
import com.workbench.domain.chat.ChatMessageRepository;
import com.workbench.domain.chat.ChatSession;
import com.workbench.domain.chat.ChatSessionRepository;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.memory.MemoryWriter;
import com.workbench.domain.toolinv.ToolInvocationRepository;
import com.workbench.domain.user.UserRepository;
import com.workbench.infra.m4.TaskJpa;
import com.workbench.infra.sys.SysUserJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

import java.util.ArrayList;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * 对话闭环（阶段 2 核心）。
 *
 * 流程：
 *   user 消息落库 → 装配 system（身份卡 + 项目信息）→ 带历史调 LLM（流式）
 *   → token 逐段发事件 → 完成后 assistant 全文落库
 *
 * 工具（只读记忆）由 Spring AI 内部循环执行；写类工具与权限门在阶段 3。
 */
@Service
public class ChatService {

    /** SSE 事件：token=增量文本 / done=一轮结束 / error=异常 */
    public record ChatEvent(String type, String text) {
        static ChatEvent token(String t) { return new ChatEvent("token", t); }
        static ChatEvent done() { return new ChatEvent("done", ""); }
        static ChatEvent error(String m) { return new ChatEvent("error", m); }
    }

    private static final int HISTORY_LIMIT = 20;

    private final ChatClientManager clientManager;
    private final MemoryReader memory;
    private final ChatSessionRepository sessions;
    private final ChatMessageRepository messages;
    private final com.workbench.domain.scene.SceneRepository scenes;
    private final AuthorityService authority;
    private final DispatchService dispatch;
    private final IdeasService ideas;

    private final MemoryWriter memoryWriter;
    private final ToolInvocationRepository toolInvocations;
    private final ProjectFsService projectFs;
    private final com.workbench.infra.ai.AiSkillJpa aiSkills;
    private final TaskJpa tasks;
    private final UserRepository sceneUsers;
    private final SysUserJpa sysUsers;

    public ChatService(ChatClientManager clientManager, MemoryReader memory,
                       ChatSessionRepository sessions, ChatMessageRepository messages,
                       com.workbench.domain.scene.SceneRepository scenes,
                       AuthorityService authority, DispatchService dispatch, IdeasService ideas,
                       MemoryWriter memoryWriter, ToolInvocationRepository toolInvocations,
                       ProjectFsService projectFs, com.workbench.infra.ai.AiSkillJpa aiSkills,
                       TaskJpa tasks, UserRepository sceneUsers, SysUserJpa sysUsers) {
        this.clientManager = clientManager;
        this.memory = memory;
        this.sessions = sessions;
        this.messages = messages;
        this.scenes = scenes;
        this.authority = authority;
        this.dispatch = dispatch;
        this.ideas = ideas;
        this.memoryWriter = memoryWriter;
        this.toolInvocations = toolInvocations;
        this.projectFs = projectFs;
        this.aiSkills = aiSkills;
        this.tasks = tasks;
        this.sceneUsers = sceneUsers;
        this.sysUsers = sysUsers;
    }

    /** 新建场景会话（标题缺省用「场景名 · MM-dd HH:mm」），归属当前用户。 */
    public ChatSession createSession(String sceneId, String title, Long userId) {
        scenes.findById(sceneId)
                .orElseThrow(() -> new java.util.NoSuchElementException("场景不存在: " + sceneId));
        String name = (title == null || title.isBlank())
                ? "会话 · " + java.time.format.DateTimeFormatter.ofPattern("MM-dd HH:mm")
                        .format(java.time.LocalDateTime.now())
                : title;
        return sessions.save(new ChatSession(
                java.util.UUID.randomUUID().toString().substring(0, 8),
                sceneId, userId, name, "active", false,
                java.time.Instant.now(), java.time.Instant.now()));
    }

    /** userId 非 null = 只看自己的；null = 全部（admin）。 */
    public List<ChatSession> sessionsOf(String sceneId, Long userId) {
        return sessions.findByScene(sceneId, userId);
    }

    /** 钉住会话为场景常驻（每场景最多一个，钉新自动取消旧）。 */
    public void pin(String sessionId, Long callerId, boolean admin) {
        ChatSession s = sessions.findById(sessionId)
                .orElseThrow(() -> new java.util.NoSuchElementException("会话不存在"));
        assertCanUse(s, callerId, admin);
        // 清掉该场景已有的钉住
        for (ChatSession other : sessions.findByScene(s.sceneId(), null)) {
            if (other.pinned()) {
                sessions.save(new ChatSession(other.id(), other.sceneId(), other.userId(),
                        other.title(), other.status(), false,
                        other.createdAt(), java.time.Instant.now()));
            }
        }
        sessions.save(new ChatSession(s.id(), s.sceneId(), s.userId(), s.title(), s.status(), true,
                s.createdAt(), java.time.Instant.now()));
    }

    public void unpin(String sessionId, Long callerId, boolean admin) {
        ChatSession s = sessions.findById(sessionId)
                .orElseThrow(() -> new java.util.NoSuchElementException("会话不存在"));
        assertCanUse(s, callerId, admin);
        sessions.save(new ChatSession(s.id(), s.sceneId(), s.userId(), s.title(), s.status(), false,
                s.createdAt(), java.time.Instant.now()));
    }

    public List<ChatMessage> messagesOf(String sessionId, Long callerId, boolean admin) {
        ChatSession s = sessions.findById(sessionId)
                .orElseThrow(() -> new java.util.NoSuchElementException("会话不存在"));
        assertCanUse(s, callerId, admin);
        return messages.findBySession(sessionId);
    }

    /** 会话工具调用轨迹（落库回放；倒序存储，前端可反转）。 */
    public List<com.workbench.domain.toolinv.ToolInvocation> toolsOf(
            String sessionId, Long callerId, boolean admin) {
        ChatSession s = sessions.findById(sessionId)
                .orElseThrow(() -> new java.util.NoSuchElementException("会话不存在"));
        assertCanUse(s, callerId, admin);
        return toolInvocations.findBySession(sessionId, 200);
    }

    /** 发送一条用户消息（校验会话归属），返回流式事件。 */
    public Flux<ChatEvent> send(String sessionId, String content, Long callerId, boolean admin) {
        ChatSession session = sessions.findById(sessionId)
                .orElseThrow(() -> new NoSuchElementException("会话不存在: " + sessionId));
        assertCanUse(session, callerId, admin);

        messages.append(ChatMessage.now(sessionId, "user", content));

        String system = buildSystemPrompt(session.sceneId());
        List<Message> history = historyOf(sessionId);

        // 工具事件通道：工具方法在 Spring AI 内部线程里执行，事件经带缓冲的
        // unicast Sinks merge 进 token 流（前端看到「正在读取项目信息…」过程条）
        Sinks.Many<ChatEvent> toolSink = Sinks.many().unicast().onBackpressureBuffer();
        ToolTracer tracer = new ToolTracer(toolSink::tryEmitNext, toolInvocations,
                sessionId, admin, callerId);

        MemoryTools readTools = new MemoryTools(memory, session.sceneId(), tracer);
        WriteTools writeTools = new WriteTools(authority, dispatch, ideas,
                memory, memoryWriter, tracer, sessionId, session.sceneId(), admin, callerId);
        ProjectTools projectTools = new ProjectTools(projectFs, session.sceneId(), tracer, admin);
        TaskTools taskTools = new TaskTools(tasks, sceneUsers, sysUsers, tracer, callerId, admin);

        StringBuilder full = new StringBuilder();
        Flux<ChatEvent> tokens = clientManager.chatClient().prompt()
                .system(system)
                .messages(history)
                .user(content)
                .tools(readTools, writeTools, projectTools, skillTools(tracer), taskTools)
                .stream()
                .content()
                .map(ChatEvent::token)
                .doOnNext(ev -> full.append(ev.text()));
        Flux<ChatEvent> merged = Flux.merge(
                // tokens 结束时补 complete，否则 toolSink 永不结束 → merged 不完成 → done 永不发
                tokens.doFinally(s -> toolSink.tryEmitComplete()),
                toolSink.asFlux());
        return merged
                .concatWith(Flux.just(ChatEvent.done()))
                // 完成或客户端中途断开都落库（断开存已有部分；错误不落）
                .doFinally(signal -> {
                    if (signal == reactor.core.publisher.SignalType.ON_COMPLETE
                            || signal == reactor.core.publisher.SignalType.CANCEL) {
                        String answer = full.toString().trim();
                        if (!answer.isEmpty()) {
                            messages.append(ChatMessage.now(sessionId, "assistant", answer));
                        }
                    }
                })
                .onErrorResume(e -> Flux.just(ChatEvent.error("LLM 调用失败: " + e.getMessage())));
    }

    /**
     * 无头运行（阶段 D）：不经过聊天面板 SSE，同步跑完一轮 agent 循环（读状态→工具→写 §〇）。
     * 会新建一条「无头 · …」会话并落库 user/assistant 消息，便于事后审计。
     * 返回完整 assistant 文本；失败抛异常。
     */
    public HeadlessResult headlessRun(String sceneId, String task, Long userId, boolean admin) {
        if (task == null || task.isBlank()) {
            throw new IllegalArgumentException("任务不能为空");
        }
        scenes.findById(sceneId)
                .orElseThrow(() -> new NoSuchElementException("场景不存在: " + sceneId));

        String title = "无头 · " + java.time.format.DateTimeFormatter.ofPattern("MM-dd HH:mm")
                .format(java.time.LocalDateTime.now());
        ChatSession session = createSession(sceneId, title, userId);
        String sessionId = session.id();
        String content = task.trim();

        messages.append(ChatMessage.now(sessionId, "user", content));

        String system = buildSystemPrompt(sceneId) + """

                ── 无头模式 ──
                你现在是主动型 Agent（无人值守）。请直接干活：
                - 先用工具查证现状（readProjectInfo / listProjectFiles 等）
                - 能推进的就推进（写记忆 / refreshHandoff / 派单）
                - 最后用简短要点汇报：做了什么、现状、卡点、下一步
                - 不要寒暄，不要反问「要不要我继续」
                """;

        // 无头不推 SSE：tool 事件只落库
        ToolTracer tracer = new ToolTracer(ev -> { /* no-op sink */ }, toolInvocations,
                sessionId, admin, userId);

        MemoryTools readTools = new MemoryTools(memory, sceneId, tracer);
        WriteTools writeTools = new WriteTools(authority, dispatch, ideas,
                memory, memoryWriter, tracer, sessionId, sceneId, admin, userId);
        ProjectTools projectTools = new ProjectTools(projectFs, sceneId, tracer, admin);
        TaskTools taskTools = new TaskTools(tasks, sceneUsers, sysUsers, tracer, userId, admin);

        try {
            String answer = clientManager.chatClient().prompt()
                    .system(system)
                    .user(content)
                    .tools(readTools, writeTools, projectTools, skillTools(tracer), taskTools)
                    .call()
                    .content();
            String text = answer == null ? "" : answer.trim();
            if (!text.isEmpty()) {
                messages.append(ChatMessage.now(sessionId, "assistant", text));
            }
            return new HeadlessResult(sessionId, text);
        } catch (RuntimeException e) {
            String err = "无头运行失败: " + e.getMessage();
            messages.append(ChatMessage.now(sessionId, "assistant", "⚠ " + err));
            throw new IllegalStateException(err, e);
        }
    }

    public record HeadlessResult(String sessionId, String answer) {
    }

    /** 会话使用权：user 只能动自己的会话（null 归属的历史会话 = admin 专有）。 */
    private static void assertCanUse(ChatSession s, Long callerId, boolean admin) {
        if (admin) return;
        if (s.userId() == null || !s.userId().equals(callerId)) {
            throw new IllegalStateException("这不是你的会话");
        }
    }

    /** system 提示 = 场景身份卡 + 项目信息（§〇 在文件里自带）。 */
    private String buildSystemPrompt(String sceneId) {
        String identity = memory.readText(sceneId + "/身份卡.md").orElse("（本场景没有身份卡）");
        String project = memory.readText(sceneId + "/项目信息.md").orElse("（本场景没有项目信息）");
        String base = """
                你是个人工作台里的场景助手。当前场景：%s

                ── 身份卡 ──
                %s

                ── 项目信息 ──
                %s

                规矩：
                1. 回答贴合身份卡的职责与口吻；进度/资产类问题先用 readProjectInfo 等工具查证，不要凭空编造
                2. 写文件只走 writeMemoryFile：自己的地盘直写；共享板要等主人批准（系统会告诉你申请 id，批准前别重复发起）；别人的地盘和规则文件会拒绝——需要协作就走 createDispatch 派单，不要硬闯
                3. 零散念头用 addIdea 先存下来；可执行事项用 addTask 记入待办（与场景待办面板、后台任务管理同步）
                4. 用户问待办清单用 listOpenTasks；完成/勾掉用 completeTask；改措辞用 updateTask
                5. 本场景若绑定了项目目录（真实磁盘目录，如发票/代码仓库/书架），用 listProjectFiles / readProjectFile 浏览，
                   用 writeProjectFile / createProjectDir 整理（仅管理员）。干完活用 refreshHandoff 刷新 §〇 交接
                6. 回答用简体中文，直接、先结论后原因
                """.formatted(sceneId, identity, project);
        String skillDir = skillDirectory();
        return skillDir.isEmpty() ? base : base + "\n\n── 可用技能（命中用途时先用 load_skill 加载正文再回答） ──\n" + skillDir;
    }

    /** 启用 Skill 目录（name + description），空时返回空串 */
    private String skillDirectory() {
        var all = aiSkills.findByEnabledTrueOrderBySortOrderAscIdAsc();
        StringBuilder sb = new StringBuilder();
        for (var s : all) {
            // 仅 autoTrigger=true 的启用 Skill 进入主对话目录；关闭的仅供功能按钮按名称读取
            if (!Boolean.TRUE.equals(s.autoTrigger)) continue;
            sb.append("- ").append(s.name).append("：").append(s.description).append('\n');
        }
        return sb.toString();
    }

    private SkillTools skillTools(com.workbench.ai.ToolTracer tracer) {
        return new SkillTools(aiSkills, tracer);
    }

    /** 最近 HISTORY_LIMIT 条历史（不含 system），转 Spring AI 消息。 */
    private List<Message> historyOf(String sessionId) {
        List<ChatMessage> recent = messages.findBySession(sessionId);
        int from = Math.max(0, recent.size() - HISTORY_LIMIT);
        List<Message> result = new ArrayList<>();
        for (ChatMessage m : recent.subList(from, recent.size())) {
            if ("user".equals(m.role())) {
                result.add(new UserMessage(m.content()));
            } else if ("assistant".equals(m.role())) {
                result.add(new AssistantMessage(m.content()));
            }
        }
        // 最后一条 user 已在 prompt().user() 里传，去重
        if (!result.isEmpty() && result.getLast() instanceof UserMessage) {
            result.removeLast();
        }
        return result;
    }
}
