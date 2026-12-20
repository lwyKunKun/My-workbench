-- V33：想法「接着聊」多轮 rounds（jsonb 数组 [{at,user,ai}]）

ALTER TABLE ideas ADD COLUMN IF NOT EXISTS rounds JSONB NOT NULL DEFAULT '[]'::jsonb;
