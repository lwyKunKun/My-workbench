-- V83：知识图谱节点弱关联个人 Wiki 路径（结构表达 ↔ 编译库，不合并存储）
-- wiki_path：相对 WB_WIKI_ROOT 的 md 路径，如 personal-growth/concepts/选择必含代价.md 或 index.md
ALTER TABLE pw_knowledge_node
    ADD COLUMN IF NOT EXISTS wiki_path VARCHAR(500);

COMMENT ON COLUMN pw_knowledge_node.wiki_path IS '弱关联个人 Wiki 相对路径(磁盘真源；空=未关联；文件删除后保留供前端提示失效)';
CREATE INDEX IF NOT EXISTS idx_pw_knowledge_node_wiki_path ON pw_knowledge_node(wiki_path)
    WHERE wiki_path IS NOT NULL AND wiki_path <> '';
