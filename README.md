# workbench —— 个人 AI 工作台

从「DeepSeek Harness 插件工作台」重构为独立产品：Spring Boot 4 + PostgreSQL 后端、React + TS 前端，AI 能力走 Spring AI（阶段 2），记忆仓库用 Markdown 文件（目录可配置）。

旧系统（dsh 插件）已归档，不再依赖

## ✨ 功能特点

- 🗂️ **角色场景**：15 个角色场景（工作 / 投资 / 阅读 / 复盘…）按分类分组，从旧系统 scenarios 一键导入 PostgreSQL
- 🧱 **场景网格**：每个场景独立网格布局（cols + col/row/w/h），面板按类型注册动态接入
- 🔐 **角色制认证**：JWT 无状态登录；首个注册用户自动成为 admin，之后为 user——场景/记忆/面板共享，会话/想法/留痕按人归属（user 只看自己，admin 看全部），仪表盘/周报/设置/写痕/写权限审批为管理员专属；AI 写工具仅对 admin 会话开放
- 🔌 **分层后端**：wb-domain（领域+端口）→ wb-application（用例）→ wb-infra（JPA/PG 实现端口），依赖方向单向，Flyway 管表结构
- 📁 **记忆文件化**：Markdown 记忆仓库继续走文件系统（目录可配置），结构化数据进 PG——AI 与人直接读写文档的工作模型不丢

## 结构（对齐个人项目标准模板）

```
frontend/                 # React 19 + TS + Vite
└── src/
    ├── types/            # API 类型定义
    ├── views/            # 页面视图（SceneWorkspace 等）
    └── services/         # API 调用层（前端只经此层访问后端）
backend/                  # Spring Boot 4 多模块（Java 21）
├── wb-domain/            #   领域模型与端口
├── wb-application/       #   用例编排
├── wb-infra/             #   JPA/PostgreSQL/Flyway 实现
├── wb-ai/                #   Spring AI（阶段 2）
└── wb-api/               #   启动模块 + HTTP API
docs/adr/                 # 架构决策记录
deploy/docker-compose.yml # PostgreSQL 17
deploy.sh                 # 本地一键启动
```

## 本机环境

```
JDK 21 与 Maven 手工安装（参考 ADR-000 环境备忘），JAVA_HOME/PATH 写入 shell 配置
```

## 起服务

### Docker 一键全栈（推荐）

```bash
./deploy.sh docker          # 一键构建并启动 PG + Redis + 后端 + 前端（Nginx）四个容器
./deploy.sh docker-stop     # 停前后端容器（保留 PG/Redis 与数据）
./deploy.sh docker-down     # 停掉并移除全部容器（保留数据卷）
./deploy.sh docker-logs     # 跟踪前后端日志
```

也可直接用 Compose（等效命令）：

```bash
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
```

- 入口不变：场景工作台 http://127.0.0.1:5173/ ，管理后台 http://127.0.0.1:5173/admin/login （后端接口同时映射在 `8080`）
- 复用既有 PostgreSQL 数据卷 `deploy_wb-pgdata`，已有用户/菜单/密码箱/知识库数据不丢
- 宿主机 `~/Documents`、`~/Desktop`、`~/a-stock-data-desktop` 按原路径挂载进后端容器，记忆库、书架、项目文件、OSS 文件照常读写

### 宿主机开发模式

```bash
./deploy.sh          # PG/Redis 容器 + 宿主机后端(8080) + 前端 Vite(5173)
./deploy.sh stop     # 停前后端
```

手动分步：

```bash
cd deploy && docker compose up -d postgres redis   # 1) 数据库与缓存（只起这两个）
cd backend && mvn -pl wb-api spring-boot:run # 2) 后端（首次自动 Flyway 建表+导入场景）
cd frontend && npm install && npm run dev    # 3) 前端（/api 代理到 8080）
```

打开 http://127.0.0.1:5173 —— 左侧 15 个角色场景，右侧场景网格。

## 里程碑

| 阶段 | 内容 | 状态 |
|---|---|---|
| 0 | 地基：多模块 + PG + 场景列表 + React 壳 | ✅ |
| 0.5 | 目录结构对齐个人模板（frontend/backend/deploy.sh） | ✅ |
| 1 | 记忆只读 + 面板体系（identity/memory/indexmap/文件树，74 面板导入，进入场景留痕） | ✅ |
| 2 | Spring AI 对话闭环：SSE 流式 + 记忆只读工具 + ChatPanel 替代 harness | ✅ |
| 3 | 写权限门（五档分档+人机共批）+ 派单闭环（负载闸）+ 想法库 + 写痕 | ✅ |
| 4 | 面板全家桶（体检/仪表盘/评分卡/设置）+ 历史数据导入（1383 留痕/37 派单/2 评分卡）+ 周报素材自动聚合 | ✅ |
| 5 | 产品化：单端口部署（后端托管前端 SPA）+ launchd 常驻（自启+崩溃拉起）+ PWA | ✅ |
| 5.5 | 认证：注册/登录/角色（admin·user）+ JWT + 个人数据隔离 | ✅ |

## 日常使用（阶段 5 后的形态）

**开机后点一下 Dock 里的「工作台」图标就用，其余全自动。**

一次性设置：
1. Docker Desktop → 设置 → 勾选「Start Docker Desktop when you sign in」（PG 容器 `restart: unless-stopped` 会跟着自动起）
2. `./deploy.sh install` —— 构建产物 + 装 launchd 常驻（`~/Library/LaunchAgents/com.workbench.plist`）
3. Chrome/Edge 打开 http://127.0.0.1:8080 → 菜单「投射、保存和分享」→「在应用窗口中打开 / 安装应用」→ Dock 出现独立图标

| 形态 | 入口 | 说明 |
|---|---|---|
| Docker 一键全栈 | **http://127.0.0.1:5173** | `./deploy.sh docker`；PG/Redis/后端/Nginx 前端四容器，重启自动拉起 |
| 生产（宿主机） | **http://127.0.0.1:8080** | 单端口：后端托管前端 SPA；launchd 守护（杀进程自动拉起） |
| 开发 | 前端 5173（代理 8080） | `./deploy.sh` / `./deploy.sh stop` |

运维命令：`./deploy.sh install`（改代码后重新构建常驻版）/ `uninstall` / `open`；常驻日志 `/tmp/wb-api-launchd.log`。
