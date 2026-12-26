# AGENTS.md — workbench 项目指引

前后端分离的个人 AI 工作台 + 管理后台（仿若依多模块 / personal-work 能力移植）。

- **场景壳** `/`：角色场景网格、文件记忆、Chat、权限门（原 workbench 主路径，面板体系不与 admin 侧互通）
- **后台壳** `/admin`：系统管理 / 运维监控 / AI·知识 / 内容创作（对齐 personal-work 菜单）。**双布局（对齐 personal-work 工作台，2026-12-26）**：`/admin` 默认入口 = WorkspaceChat 对话工作台，工作台路径（`/admin`、`/dashboard`、`today`、`tasks`、`flash`、`notes`、`mindmaps`、`repos`、`task`、`security/vault`）用 WorkspaceSidebar + WorkspaceTools 工具抽屉（`ported/workspace-sidebar.tsx`、`ported/workspace/tools/`），其余路径用后台菜单侧栏 AppSidebar（getRouters 动态下发，DOM 未动）；控制台在 `/admin/dashboard`；⌘⇧F 跳闪念、侧栏清空上下文（⌘N）、⌘K 命令面板
- **后端**：Spring Boot 4.2 + Java 21 多模块 Maven；场景侧 JPA + Flyway，后台能力 Sa-Token + Redis
- **前端**：Vite + React 19 + TS；场景 UI（Nature Distilled）与 admin UI（shadcn-admin / zinc 主题）双壳共存
- **数据库**：PostgreSQL 17 + pgvector（本地 compose，镜像 `pgvector/pgvector:0.8.2-pg17`）；知识库/RAG 已落地（V42+，混合检索语义+关键词 RRF 已接）

> 本文件由 personal-work `AGENTS.md` **整份移植并按 workbench 现状改写**。约定优先于习惯；改架构先改本文。

---

## 目录总览

```
workbench/
├── frontend/                      # 前端（Vite + React 19）
│   └── src/
│       ├── App.tsx / views/       # 场景壳 /
│       ├── services/              # 场景 API 调用层
│       ├── components/ui/         # 场景 shadcn 原子组件
│       ├── styles.css             # Nature Distilled + Tailwind
│       └── admin/                 # 后台壳 /admin/*
│           ├── AdminApp.tsx
│           ├── api/               # 后台 client + system API
│           ├── components/ui/     # shadcn-admin 风格原子组件（勿手改风格）
│           ├── components/layout/ # Sidebar / Header / PageShell / Nav*
│           ├── layout/            # AdminLayout、路由挂载
│           ├── pages/             # system/* + monitor/*
│           └── styles/            # theme.css（zinc）+ admin.css
├── backend/                       # Maven 父工程 workbench-server
│   ├── wb-common/                 # 通用：R / TableDataInfo / 注解 / 工具
│   ├── wb-domain/                 # 场景领域模型与端口（DDD）
│   ├── wb-application/            # 场景用例编排
│   ├── wb-infra/                  # JPA / Flyway / 文件记忆等实现
│   │   └── src/main/resources/db/migration/   # V1… 续号，当前至 V51+
│   ├── wb-ai/                     # Spring AI（场景 Chat；M3 扩 KB/RAG）
│   └── wb-api/                    # 启动模块 + HTTP
│       ├── api/                   # 场景 API
│       └── api/admin/             # 后台 Controller / Sa-Token / 服务
├── deploy/docker-compose.yml      # 全栈编排（PostgreSQL + Redis + backend + frontend，name=deploy 沿用 deploy_wb-pgdata）
├── deploy/Dockerfile.backend      # 后端多阶段镜像（Maven 构建 → JRE21 运行，带 fontconfig 供验证码）
├── deploy/Dockerfile.frontend     # 前端多阶段镜像（Vite 构建 → Nginx 托管并反代 API/SSE/WebSocket）
├── deploy/nginx.conf              # Nginx 代理配置（规则与 vite.config.ts 对齐）
├── deploy/maven-settings.xml      # Docker 内 Maven 阿里云镜像加速
├── deploy.sh
├── docs/
├── README.md
└── AGENTS.md                      # 本文件（Agent 真源）
```

对照 personal-work 模块映射（移植时按此找代码）：

| personal-work | workbench |
| --- | --- |
| personal-work-common | `wb-common`（+ 部分约定在 `api/admin`） |
| personal-work-system | 后台 domain/service 现多在 `wb-api/api/admin` + `wb-infra` 实体；后续可拆 `wb-system` |
| personal-work-framework | `wb-api` 内 SaTokenConfig / LogAspect / GlobalAdminExceptionHandler |
| personal-work-quartz | M2 轻量 `JobSchedulerService`（非完整 Quartz 集群）；完整 Quartz 可后补 |
| personal-work-ai | `wb-ai`（场景）+ M3 规划 KB/RAG/模型中心 |
| personal-work-admin | `wb-api` |
| shadcn-admin | `frontend/src/admin` |
| infra/docker-compose | `deploy/docker-compose.yml` |

---

## 后端

### 技术栈（版本以 `backend/pom.xml` 为准）

| 组件 | 版本/说明 | 要点 |
| --- | --- | --- |
| Spring Boot | 4.2.1 | 本机 **Java 21**（personal-work 用 25；有 JDK 25 可改 `java.version`）；虚拟线程已开 |
| JPA + Flyway | Boot 管理 | **场景表与已有 sys_* 走 JPA 实体**；结构只增 Flyway，`ddl-auto: validate` |
| Sa-Token | 1.46.0 | `sa-token-spring-boot4-starter` + **`sa-token-jackson3` + `sa-token-redis-template`**（对齐 personal-work）；后台 Bearer |
| Redis | 本地 6379 | Sa-Token 会话、缓存监控；compose 已带 |
| Redisson | 4.7.0 | **只引核心包**手动装配 `RedissonClient`（`api/config/RedissonConfig`），勿用 redisson-spring-boot-starter 抢 Lettuce |
| Resilience4j | 2.4.0 | `resilience4j-spring-boot4` |
| Oshi | 7.8.2 | 服务监控（对齐 personal-work） |
| AWS SDK v2 | 2.60.0 | S3 兼容 OSS（BOM 管理） |
| UserAgentUtils | 1.21 | 登录日志 UA 解析 |
| MapStruct | 1.6.3 | 与 Lombok 共存已配 `lombok-mapstruct-binding` |
| Spring AI | 2.1.1 | 场景 Chat（新于 personal-work 2.0.3）；OpenAI 兼容；key 只走环境变量 |
| JWT | jjwt 0.12.6 | **场景壳**登录；后台走 Sa-Token。双轨过渡，勿混用 token 语义 |
| MyBatis-Plus | 3.5.19（BOM 已钉，M3+ 启用） | 后台一期仍 JPA；整包移植 system/ai 时用 `mybatis-plus-spring-boot4-starter`，**禁止与 JPA 混同一实体** |
| tianai-captcha / jieba | 1.5.2 / 1.0.2 | BOM 已钉，验证码与分词按需引入 |
| Quartz | （可选后补） | 现 M2 为 `TaskScheduler` + `sys_job` 白名单；要 JDBC 集群再引入 QRTZ_ |
| pgvector | （M3） | 知识库落地时：镜像与 `CREATE EXTENSION vector` |
| Nacos | **不引入（一期）** | 配置真源：`application.yml` + env / `.env` |

### 模块依赖方向

```
wb-common ← wb-domain ← wb-application ← wb-infra
                                    ↖ wb-ai
wb-api（启动）依赖以上全部
```

**场景 DDD**：routes/controller → application → domain ports ← infra 实现。禁止 api 直访 JPA Repository 绕过用例（后台一期可在 `api/admin` 内聚 service，但不要反向依赖 application 破坏场景边界）。

**后台分层（对齐 personal-work，逐步靠拢）**：

- Controller：`wb-api/.../api/admin`（`system` / `monitor`；M3+ 可增 `kb` / `ai` / `dev`…）
- WebSocket：`wb-api/.../api/websocket`（站内信端点 `/websocket/message`，见前端「站内信」小节）
- 实体与迁移：`wb-infra`（`sys_*`、后续 `pw_*` / `kb_*`）
- 跨模块注解、`R` / `TableDataInfo`：`wb-common`
- 框架切面、Sa-Token、全局异常：`wb-api`（或日后 `wb-framework`）

### 统一约定

- **响应格式**：后台 `R<T> = {code, msg, data}`，分页 `TableDataInfo<T> = {total, rows, code, msg}`。**业务错误一律 HTTP 200 + 业务码**（401 未登录 / 403 无权限 / 400 校验 / 500 失败），`GlobalAdminExceptionHandler` 兜底。场景旧 API 可暂保持原 JSON，前端两套 client；渐进统一时再包一层。
- **鉴权**：
  - 后台：Sa-Token，header `Authorization: Bearer {token}`，会话存 Redis；`SecurityUtils` / `@SaCheckLogin` / `@SaCheckPermission("system:user:list")` 等。
  - 场景：现有 JWT / 拦截器；管理员能力与文件写权限五档**不**被后台 perms 替代。
  - 登录接口：`/login`、`/getInfo`、`/getRouters`、`/logout`（与 personal-work 路径对齐）；前端 vite 已 proxy。
- **逻辑删除**：personal-work 习惯 `delFlag`（0 正常 / 2 删除）。新移植表保持该约定；老场景表各循其旧，不要一次改语义。
- **Flyway**：只追加 `V{n}__xxx.sql`，**禁止改已执行历史**。后台相关：`V34` sys 底座 → `V35` 字典通知日志 → `V36` OSS → `V37` 监控任务 → `V38` 用户手机号 → `V39` 提示词 → `V40` 开发资源 → `V41` 模型中心 → `V42` 知识库（vector 扩展）→ `V43` GitHub/任务 → `V44` 闪念笔记 → `V45` 密码箱 → `V46` 思维导图 → `V47` 知识图谱 → `V48` 绘画任务 → `V49` 清理 M1 测试菜单 → `V50` 图谱规划会话 → `V51` 提示词类型/来源字典。菜单 ID 尽量与朋友表一致，减少前端写死 ID。
- **常用注解（已有/应对齐）**：`@Log` 操作日志；后续可移植 `@RateLimiter` / `@DistributedLock` / `@RepeatSubmit`（common.annotation）。
- **文件存储**：存储配置 `sys_storage_config`，后台「系统管理 → 对象存储」配置与切换；支持 **local**（根目录 `workbench.oss.local-root`，默认 `~/Documents/workbench-oss`）与 **s3**（阿里云 OSS / 腾讯云 COS / MinIO / R2，S3 SDK 2.60 协议，`OssS3ClientManager` 按指纹缓存客户端，`WHEN_REQUIRED` 校验和）。私有桶列表实时签发预签名 URL（`urlType=presign`），公共桶直链（`urlType=public`），`/system/oss/raw/{ossId}` 后端流式代理支持 Range（预览无 CORS 问题），`download` 返回带中文 `responseContentDisposition` 的预签名地址。AK/SK 由页面录入存数据库（也可环境变量），**禁止写进 git 的 yml**；`secretKey` 不返回前端。程序内 `storeBytes`（日志归档、AI 绘画）与上传共用启用存储；删除记录时同步删除远端对象。
- **记忆仓库**：Markdown 文件树，`workbench.memory-root`（默认 `~/Documents/workbench-memory`）。与 M3 知识库/RAG **并存**，不废除文件 wiki。

### 本地环境

- **后端端口** `8080`（`wb-api`）；前端 `127.0.0.1:5173`。
- **PostgreSQL**：`deploy/docker-compose.yml`；库 `workbench` / 用户密码默认 `workbench`（以 compose 与 yml 为准）。
- **Redis**：`REDIS_HOST` / `REDIS_PORT`（默认 127.0.0.1:6379），Sa-Token 与缓存监控依赖它。
- **AI key**：`WB_LLM_API_KEY` 或 `DEEPSEEK_API_KEY`；`WB_LLM_BASE_URL`（DeepSeek 默认 `https://api.deepseek.com`）、`WB_LLM_MODEL`。  
  **不要**在 chat 配置里留 `sk-placeholder` 一类占位——模型级 key 会覆盖公共 key 导致 401（报错末尾 `****lder` 即此）。
- **启动**：
  - **Docker 一键全栈（推荐）**：`./deploy.sh docker`（构建并启动 PG/Redis/backend/frontend 四个容器，自动停宿主机 8080/5173 进程；入口仍是 `http://127.0.0.1:5173/` 与 `/admin/login`）。停止：`./deploy.sh docker-stop`（只停前后端）/ `./deploy.sh docker-down`（全停但不删数据卷）；日志：`./deploy.sh docker-logs`。
    - 也可直接执行：`docker compose -f deploy/docker-compose.yml --env-file .env up -d --build`。
    - 容器内后端用服务名连 `postgres:5432` / `redis:6379`（compose `environment` 覆盖）；`.env` 与 `scenes.project_root` 中的宿主机目录（`~/Documents`、`~/Desktop`、`~/a-stock-data-desktop`）**按原路径挂载进容器**，路径零改写。
  - 宿主机开发模式：`./deploy.sh`（launchd 托管后端 `java -jar` + Vite 5173，后端脱离 Claude/Orca 进程树不被会话回收误杀；注意先 `./deploy.sh docker-stop` 释放容器端口）。
  - 生产常驻模式：`./deploy.sh install`（构建 dist + fat jar，launchd 单端口 8080）。
- **后台默认账号**：以库中 `sys_user` 为准（常见 `leiwanyue` / 重置后 `admin123`）。密码 BCrypt，无法回读明文，只能重置哈希。

### 配置约定（替代 personal-work Nacos）

personal-work 用裸 nacos-client + `Data ID = personal-work.yml`。workbench **一期不引入 Nacos**：

| personal-work | workbench |
| --- | --- |
| Nacos 真源 | `application.yml` + 环境变量 / 本地 `.env`（gitignore） |
| `pw.oss.*` / secrets | `workbench.oss.*` + env |
| `spring.ai.*` | 同名；key 仅 env |
| `pw.ai.*`（RAG 参数） | M3 引入时用 `workbench.ai.*` 或 `pw.ai.*` 并写进本文 |
| 热刷新 | 暂无；改 datasource/redis 需重启 |

敏感值（DB 密码、OSS AK/SK、AI key）**禁止写回任何进 git 的 yml**。

若日后接入 Nacos：照 personal-work——`EnvironmentPostProcessor` 晚于 ConfigData；`fail-fast` 时校验 `getServerStatus()`；`nacos.logging.default.config.enabled=false`；Boot 4 接口在 `org.springframework.boot` 顶层包。

---

## 后台能力里程碑（移植范围）

| 里程碑 | 状态 | 菜单/能力 |
| --- | --- | --- |
| **M0** 地基 | 已做 | Sa-Token、sys_user/sys_menu、`/login` `/getInfo` `/getRouters`、admin 壳 |
| **M1** 系统 | 已做 | 用户、菜单、字典、通知、登录/操作日志（清空前自动归档 CSV）、文件管理（拖拽上传/在线预览/批量删除/链接复制）、对象存储（local + S3 真实上传/预签名/连通探针/未保存配置测试） |
| **M2** 运维 | 已做 | 服务/缓存/数据库监控、轻量定时任务 |
| **M3** AI/知识 | 已做 | 提示词(4/120/121)、开发资源(6/123/124)、模型中心(138/139/142)、知识库 RAG(125–127)；`V39–V42`/`V51`；混合检索已接，语义支路仍待配 `WB_EMBEDDING_*`；工作台问答已带多轮上下文/选模型/用量统计（V57 `pw_ai_usage_log`，`/ai/usage/today`）；多轮查询改写（`kb_query_rewrite` 功能需绑定模型，超时/未绑定降级原问题）与空结果拒答（`workbench.rag.no-answer-text`，`done.refused=true`）已接；Skills 自动工具调用已接（模型 spec 勾选 supportsToolCalling 且存在自动触发 Skill 时注入目录与 load_skill 渐进式加载，管理端写库即刷新快照）；AI 写任务工具已接（场景 Chat 与工作台问答：add_task/list_open_tasks/complete_task，写入 pw_task 单一真源，与待办面板同步）；联网搜索走 Tavily（`WB_WEB_SEARCH_TAVILY_API_KEY`，未配置时工具降级不阻断对话） |
| **M4** 内容 | 已做 | GitHub(132)、任务(140)、闪念/笔记(128/129)、密码箱(130)、思维导图(131)、图谱(137)、图谱规划多轮澄清(141)、绘画/画廊(134/136)；`V43–V50`；绘画待配供应商 key |

交付顺序 **M0 → M1 → M2 → M3 → M4** 已完成（2026-12-22）。场景壳回归：`/` 登录、Chat、面板、记忆权限门；后续每次大改后回归。

### M3 已落地差异（相对 personal-work，移植时有意简化）

- **知识库检索**：已接混合检索（`KbVectorService.hybridSearch`）：语义 CTE（pgvector cosine）+ 关键词 CTE（`metadata.tokens` + PG FTS）→ FULL JOIN + RRF 融合；中文用 `CjkTokenizer` 二元滑窗（无 jieba 依赖），查询侧 OR 拼接；`WB_EMBEDDING_*` 未配时自动降级纯关键词；摄取写入 `tokens`，存量可用 `POST /kb/reindex-tokens` 补齐。朋友的 **rerank 二阶段 / 摄取队列观测仍未移植**。
- **分块**：简单段落+滑窗（`KbChunker`），非朋友方案；metadata 三键 String 约定已遵守。
- **graph_plan / KB 问答的模型解析**：朋友手动构建 openai-java client 运行时解析供应商；本仓因运行时构建不可靠（见 ChatClientManager 注释）改为**复用场景 ChatClientManager + per-request 模型名覆盖**，供应商 credential_key 仅展示。多供应商运行时切换待后续。
- **graph_plan**：已完成多轮澄清会话（`V50` `pw_graph_plan_session` + `/graph-plan` 接口）：NEED_INFO（1-3 题/轮，最多 3 轮，超限强制 READY 并把默认假设写入 plan.assumptions）→ READY → GENERATED 落库知识图谱；每轮无状态调用由 DB 历史重建提示词，解析失败修复重试一次；前端问答流页面（选项多选 + 自定义补充 + 草案卡）。

### M4 已落地差异

- **任务提醒**：`pw_task_reminder` + 每分钟扫描 + 站内信 WS 定向推送（`M4ContentService.scanDueReminders`）；服务端已读模型已实现（与铃铛「全部已读」打通）。
- **GitHub KB 同步**：`sync_rag`/`kb_*` 列已建但索引动作未接 KB 管线；闪念/导图同。接入点：保存后调 `KbIngestService.ingestText`。
- **绘画**：一期 `openai-image` 协议（智谱 CogView/火山方舟同形），同步生成（5~30s）；模型沿用 `pw_ai_model` image 类型（spec.defaultSize/sizes）；密钥 env 前置校验。参考图/图生图未做。
- **闪念/笔记**：AI 合并（flash_merge）/整理（flash_organize）已接模型中心；专栏三表已建、管理页为简版（未做章节编排）；双链已解析入库、前端轻渲染。
- **思维导图**：mind-elixir 6 编辑器 + 防抖自动保存 + JSON/MD/PNG 导出（`@mind-elixir/export-mindmap` 3x 白底）；RAG 同步未做。

### M3 知识库 / RAG（移植 personal-work-ai 时遵守）

- `vector_store` 由 Spring AI PgVectorStore 管理，MyBatis-Plus **不映射 vector 列**；写入只经 `VectorStore.add/delete`。
- 混合检索已落地为原生 SQL（`hybridSearch`）；`metadata` 中 `kb_space_id` / `kb_document_id` / `chunk_no` 一律 **String**（防 jsonb 过滤静默失效），另有 `tokens`（检索关键词支路）。
- SSE：`POST /kb/chat`，事件 `citations/delta/done/error`；前端 `fetch` + `Authorization: Bearer` 读流，**不用**原生 EventSource，不放宽 Sa-Token 白名单。
- 内部空间 marker：闪念 `internal='1'`、思维导图 `internal='2'`，主对话按 marker 合并检索。
- embedding/chat：`base-url` **必须含**厂商要求的路径前缀（如百炼 `.../compatible-mode/v1`，DeepSeek `.../v1`——以 SDK 是否只追加 `chat/completions` 为准，接错会 404）。
- 模型中心：供应商 / 模型 / 功能绑定；密钥引用路径，真 key 仍只存 env/Nacos；`disable_thinking` 等通过兼容 `extraBody` 传递。

### M3/M4 与场景壳去重

- 场景 Chat vs 知识问答：短期两套入口并存；中期场景 Chat 可挂可选 RAG 工具。
- IdeasPanel ↔ 闪念/笔记：保留场景 Ideas，admin 闪念为另一入口或日后统一数据源。
### 场景内容迁入工作台（2026-12-26 P0 落地）

- **生活 / 知识三页**已进 `/admin` 工作台（双布局工作台路径）：`/admin/life/property-fees` 物业费档案、`/admin/life/reading` 阅读、`/admin/knowledge/wiki` 个人 Wiki；侧栏 WorkspaceSidebar 直达。
- 后端 BFF `LifeWorkspaceController`（`/life/**`，Sa-Token 拦截已加）：物业费/wiki 目录浏览复用 `ProjectFsService`（scene project_root，只读）；阅读书架复用 `BookshelfService`，**真源已改为 reading 场景 project_root（Obsidian 05-Bookshelf）优先**，books-dir 仅回退。
- 个人 Wiki：固定知识库空间「个人 Wiki」自动创建（`/life/wiki/ingest?subdir=wiki|raw|kb`，按内容 hash 幂等）；入库需 `WB_EMBEDDING_*`，未配置时报 failed 并给错误明细（不阻断目录浏览）。
- nginx/vite 代理已加 `/life` 前缀。场景壳原入口保留（P2 再收口）；AI 工具内嵌（P1）后置。

- TodoPanel ↔ 任务：**已统一（2026-12-26）**。场景「命令」场景的待办面板直连 `pw_task` 单一真源（`/api/scene-task`，JWT 鉴权，username→sys_user 桥接取 user_id；自注册未建后台账号的用户会收到明确提示）；面板显示未完成 + 近 3 天完成，勾选完成/取消与后台 status/completedTime 同步，后台建的任务带「后」来源标。注意：AI 共享板 `_待办.md` 不再是面板数据源（WriteTools 提示词已去掉该示例）；AI 直接写任务的工具可作为后续增强。
- 个人中心自助维护：`/system/profile`（改昵称，同步场景 displayName）与 `/system/profile/password`（验旧密码改密，后台+场景两侧密码同步生效）；偏好设置「个人信息」页提供表单。getInfo 的昵称实时读库覆盖 Sa-Token 会话快照，改昵称后侧栏/头部立即刷新。

---

## 前端

### 技术栈（对标 personal-work / shadcn-admin，取较新 patch）

- React 19.3 + TypeScript 5.9 + **Vite 8** + Tailwind CSS 4 + shadcn/ui（Radix）
- 场景：Nature Distilled token（`src/styles.css`）
- 后台：zinc 主题（`src/admin/styles/theme.css`），作用域 `.admin-root`
- 路由：场景自管；后台 `react-router-dom`（`/admin/*`）。personal-work 原 TanStack Router 文件路由——移植 features 时改为 RR 路由表，不要半套混用
- 数据：TanStack Query 5.99 + TanStack Table；表单 react-hook-form + zod 4；状态 zustand；HTTP axios
- toast：sonner；表格：对齐 shadcn DataTable 风格（服务端分页）
- 说明：personal-work 前端钉 TS ~6；本仓暂用 TS 5.9 以保证 `tsc -b` 稳定，可随后再升

### 目录与分层

- `src/services/*` — **场景** API，只经此层访问后端
- `src/admin/api/*` — **后台** API，`client` 统一解包
- `src/admin/pages/**` — 后台页面（system / monitor；M3+ features）
- `src/admin/components/ui/*` — shadcn 原子组件，**不手改风格**；差异用 wrapper / className
- `src/admin/components/layout/*` — Sidebar、Header、PageShell、NavGroup、NavUser

### 入口分流

`src/main.tsx`：`location.pathname.startsWith('/admin')` → 动态 `import('./admin/AdminApp')`，否则场景 `App`。全页切换会重载，两套 CSS 互不长期污染。

### 站内信（WebSocket，已上线）

公告/任务类实时推送走 **WebSocket**（对齐 personal-work，不用 SSE、不用轮询）：

- **端点**：`/websocket/message?Authorization={裸token}`（握手带不了自定义头，token 走 query 参数；后端 `AuthHandshakeInterceptor` 用 `StpUtil.getLoginIdByToken` 校验，失败拒绝握手）。Spring Security 侧 `/websocket/**` 落在 `anyRequest().permitAll()`，SaInterceptor 未拦截该路径
- **后端四件套**（`wb-api/.../api/websocket/`）：`WsSessionManager`（loginId → 多连接会话表，广播/定向；loginId 统一转字符串）、`MessageHandler`（`ping`→`pong` 心跳；连接成功推 `welcome` 带在线数）、`NoticePushService`（`broadcastNotice` / `sendNoticeTo`）、`WebSocketConfig`
- **消息信封**：`{type, ...}`——`welcome`（在线数）/ `notice`（`{title, noticeType, content, time, sourceId?}`；`noticeType` 1=通知 2=公告，`sourceId` 供前端去重）。新推送类型沿用该信封，勿自造格式
- **发布钩子**：`SysNoticeController` 新增/编辑公告后调 `broadcastNotice`；定向推送用 `sendNoticeTo(loginId, ...)`（登录 id 为 Sa-Token loginId）
- **前端**：`hooks/use-websocket.ts`（AdminLayout 挂载）——30s 心跳、断线重连（5s × 次数，最多 5 次）、token 取 `wb_admin_token`；收到 `notice` → `notice-store`（zustand，列表 50 条封顶 + 未读数）+ sonner toast（**右下角**，`AdminLayout` 的 Toaster `position="bottom-right"`）
- **铃铛**：`components/layout/notice-bell.tsx`——未读角标（99+ 封顶）、Popover 列表、「全部已读」清本地计数、点击跳 `/admin/system/notice`。会话级存储不持久化，历史消息以通知公告页为准
- **约定**：站内信只做**会话内**未读，不做服务端已读模型（朋友仓库任务提醒的服务端已读是例外）；新增推送场景复用现有通道与 store，不要另起 SSE/轮询

### 开发约定与坑

- **代理**：`vite.config.ts` 将 `/api`、`/login`、`/getInfo`、`/getRouters`、`/system`、`/monitor` 转到 `127.0.0.1:8080`；`/websocket` 额外带 `ws: true`（站内信 WS 透传）。后端地址可用环境变量扩展（对齐 `VITE_API_TARGET` 习惯）。
- **响应解包**：业务 HTTP 200，按 `body.code === 200` 判定；401 清登录态并跳 `/admin/login`（或场景登录页）。用封装 `request` / `requestTable`，不要裸 axios 分叉错误处理。
- **登录流程**：登录成功后**先持久化 token，再调 getInfo**（顺序不能反）；再拉 `getRouters` 生成侧栏。
- **Markdown**：react-markdown v10+ 组件 props 不再支持 `className`，用 `components` 映射 + 包装元素 className。
- **主题**：改 admin 颜色只动 `admin/styles/theme.css` 的 CSS 变量；改场景只动 Nature Distilled token。两边变量名可能同名（`--background` 等），靠 `.admin-root` 作用域隔离。
- 命令：`npm run dev` / `npm run build`；改 UI 后 `npx tsc -b` 兜住。

---

## 菜单约定

- 侧栏由后端 **`/getRouters`** 动态下发；`order_num` 越小越靠上。
- 系统管理 / 监控等框架级菜单固定 **`order_num >= 90`** 靠底部；业务菜单用小值靠顶。
- 新增顶级菜单必须是 **目录 + 子菜单**；菜单 ID 在现有最大值上递增，**避开已占用 ID**（与 personal-work 对齐的 100+ 段已用；朋友侧曾用至 2106，移植 M3/M4 种子时直接复用其 ID 更省事）。
- 按钮权限 `perms`（如 `system:user:add`）控制按钮显隐与接口鉴权，前后端同名。

---

## Git 约定

- **每完成一个功能立即 commit**；message 用中文或 `feat:/fix:` 前缀（与仓库已有中文 commit 风格一致即可）。
- staging **只 add 本次功能文件**，禁止无脑 `git add -A` / `git add .`（工作区常有未提交的并行改动）。
- 不提交：`.env`、密钥、`logs/`、`data/`、`node_modules/`、本地记忆/OSS 目录。
- 未用户明确要求时，不 `git push`；push 后若项目有部署脚本再按 README/用户规则执行。

---

## Agent 工作准则（本仓库）

1. **先读本文与 `README.md`**，再改代码；大范围移植 personal-work 时对照 Desktop `personal-work-master` 源码，**改包名** `top.lspan.personalwork` → `com.workbench`，不要引入 Nacos 除非用户要求。
2. **双壳**：不要用 admin CRUD 替换场景主路径；不要删 Markdown 记忆根。
3. **Flyway 只追加**；菜单种子用 `WHERE NOT EXISTS` 幂等插入。
4. **密码**：BCrypt；重置用已知哈希，不编造「可逆解密」。
5. **回复语言**：与用户沟通用**简体中文**；代码标识符英文；注释仅必要时中文。
6. **范围**：用户要「整套移植」时按 M0→M4 推进并在本文更新状态；不要静默缩 scope。
7. 启动/联调默认：`http://127.0.0.1:5173/` 场景，`http://127.0.0.1:5173/admin/login` 后台。

---

## 验证清单（每个里程碑）

1. `docker compose -f deploy/docker-compose.yml up -d`：PG + Redis
2. `wb-api` 启动无报错，Flyway 到最新
3. `/` 场景登录、Chat、面板、记忆读写权限仍可用
4. `/admin` 动态菜单与分组一致；无 perms 返回 403
5. M3+：上传文档 → 向量 → SSE 问答带 citations；模型切换生效
6. 回归：AI 写记忆权限卡、派单、文件 project_root 浏览

---

## 风险（需接受）

- 产品变重：Redis /（可选）MP / 向量 使一键启动更复杂，`deploy.sh` 需同步。
- JPA +（未来）MP 双持久化有心智成本，实体边界必须清。
- 两套 AI 入口（场景 Chat vs KB Chat）需在 UI 标清。
- personal-work 是快照移植，不与朋友仓库自动同步。
