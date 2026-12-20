-- V30：想法库对齐旧系统——AI 建议列 + 中文状态 + 可更新

ALTER TABLE ideas ADD COLUMN IF NOT EXISTS advice TEXT;
ALTER TABLE ideas ADD COLUMN IF NOT EXISTS advice_at TIMESTAMPTZ;

-- 状态字段加宽（中文状态：新想法/跟进中/已转交/放弃）
ALTER TABLE ideas ALTER COLUMN status TYPE VARCHAR(32);

-- 旧英文状态迁移
UPDATE ideas SET status = '新想法' WHERE status IN ('open', 'OPEN', '');
UPDATE ideas SET status = '已转交' WHERE status IN ('done', 'DONE');
UPDATE ideas SET status = '放弃' WHERE status IN ('dropped', 'DROPPED', 'drop');
UPDATE ideas SET status = '跟进中' WHERE status IN ('doing', 'follow');
