-- 知识图谱节点支持手写正文 / 关联笔记两种内容模式（对齐 personal-work V26）
ALTER TABLE pw_knowledge_node
    ADD COLUMN IF NOT EXISTS note_mode VARCHAR(16) NOT NULL DEFAULT 'INLINE',
    ADD COLUMN IF NOT EXISTS linked_note_id BIGINT;

COMMENT ON COLUMN pw_knowledge_node.note_mode IS '节点内容模式(INLINE手写Markdown内容 LINK关联已有笔记)';
COMMENT ON COLUMN pw_knowledge_node.linked_note_id IS '关联笔记 id(仅 LINK 模式有效，笔记删除后保留供前端提示失效)';

CREATE INDEX IF NOT EXISTS idx_pw_knowledge_node_linked_note ON pw_knowledge_node(linked_note_id);

-- 补齐图谱规划会话备注列（对齐 personal-work V31）
ALTER TABLE pw_graph_plan_session
    ADD COLUMN IF NOT EXISTS remark VARCHAR(500);
