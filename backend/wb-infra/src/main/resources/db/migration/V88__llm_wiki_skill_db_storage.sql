-- V88：llm_wiki Skill 适配数据库存储（真源 pw_wiki_page，不再依赖磁盘目录）
UPDATE pw_ai_skill
SET description = '当用户要编译/摄取/整理个人 Wiki、按 Wiki 结构深度提问并沉淀、做 Wiki 健康检查(lint)或处理 audit 反馈时使用；页面真源存于数据库 pw_wiki_page（多根=逻辑分组），普通知识库闲聊、资料检索、与 Wiki 无关的编码/股票/待办不要触发。',
    content = REPLACE(content,
        'Wiki 真源` | 磁盘目录 `workbench.wiki-root`（Obsidian `03-LLM-wiki`）下的 `raw/` + `wiki/` + `CLAUDE.md` + `log/` + `audit/`',
        'Wiki 真源` | 数据库表 `pw_wiki_page`（多根=逻辑分组 rootCode，页面以逻辑路径 path 组织：raw/、wiki/、CLAUDE.md、log/、audit/）'),
    update_time = NOW()
WHERE name = 'llm_wiki';
