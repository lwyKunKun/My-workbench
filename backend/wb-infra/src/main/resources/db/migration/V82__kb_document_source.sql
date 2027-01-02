-- V82：知识库文档来源标记（P0：区分「Wiki 同步 / raw 同步 / 手动上传」）+ 空间最近同步时间
-- source_type: wiki_sync=Wiki 主目录同步, raw_sync=raw 原文同步, upload=手动上传/直传
-- source_path: 相对 WB_WIKI_ROOT 的路径（Wiki 同步时= 入库时的相对路径，用于按路径回读重建）

ALTER TABLE kb_document ADD COLUMN IF NOT EXISTS source_type VARCHAR(16) NOT NULL DEFAULT 'upload';
ALTER TABLE kb_document ADD COLUMN IF NOT EXISTS source_path VARCHAR(500);
COMMENT ON COLUMN kb_document.source_type IS '来源(wiki_sync=Wiki主目录同步/raw_sync=raw原文同步/upload=手动上传)';
COMMENT ON COLUMN kb_document.source_path IS 'Wiki 相对路径(用于按路径回读重建索引)';
CREATE INDEX IF NOT EXISTS idx_kb_document_source_type ON kb_document(space_id, source_type);

-- 「个人 Wiki」空间的 remark 复用为最近同步摘要（JSON: syncedAt/subdir/ingested/skipped/failed）
COMMENT ON COLUMN kb_space.remark IS '备注(「个人 Wiki」空间复用为最近同步摘要 JSON: syncedAt/subdir/ingested/skipped/failed)';
