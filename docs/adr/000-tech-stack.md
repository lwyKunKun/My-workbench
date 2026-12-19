# ADR-000：技术栈与数据分层

- 状态：已接受
- 日期：2026-12-19
- 决策人：机主 + Claude

## 背景

把「DeepSeek Harness 插件工作台」重构为独立产品（web + 可演进桌面端）。
旧系统：Node(server.mjs ~3100 行) + vanilla JS 前端(~7500 行) + jsonl/markdown 数据，AI 面板依赖 dsh 引擎。

## 决策

### 技术栈（机主指定）

| 层 | 选型 | 版本（钉死） |
|---|---|---|
| 语言 | Java | JDK 21（Temurin，`~/opt/jdk21`） |
| 框架 | Spring Boot | **4.2.1** |
| AI | Spring AI | **2.1.1**（BOM 已入 parent，阶段 2 启用依赖） |
| 数据库 | PostgreSQL | 17（Docker compose） |
| ORM | Spring Data JPA | 随 Boot 4.2.1（机主选定，不混用 MyBatis） |
| 迁移 | Flyway | 随 Boot |
| 前端 | React + TypeScript + Vite | React 19 |

### 数据分层（核心约束）

1. **PostgreSQL**：scenes / panels / act_logs（V1），后续 ideas、scores、dispatch、writes、chat_sessions、chat_messages、tool_invocations、memory_index
2. **文件系统**（`workbench.memory-root`，挂接现有目录，不搬迁）：
   `memory/{scene}/身份卡.md、项目信息.md、…`、附件 PDF/图片
   —— AI 与人直接读写 Markdown 是本产品的工作模型，禁止整库 BLOB 化
3. **派单回执**：状态机与索引进库；回执正文可继续落 `.md`，库内存 `receipt_path` 引用

### 模块结构（依赖单向）

```
wb-api → wb-application → wb-domain ← wb-infra(实现端口)
                ↓                ↑
              wb-ai（阶段 2：Spring AI 工具/对话）
```

### 环境事实

- Intel Mac（x86_64）：Homebrew 已停止供包 → JDK/Maven 手工装于 `~/opt/`
- Docker Desktop 已装（daemon 需手动启动）
- Node 26（nvm）✓

## 后果

- 旧工作台（dsh 插件）并行保留，新旧共享 memory 目录
- 场景 json → PG 的导入走 Flyway 种子（V2），后续面板数据阶段 1 导入
- Spring AI 版本随 Boot 4 线演进，升级时改 parent + BOM 两个版本号即可
