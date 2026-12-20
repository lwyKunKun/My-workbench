-- V28：常驻会话钉住——每个场景可钉一个默认会话（钉新自动取消旧），
-- ChatPanel 打开永远先进钉住会话，长期上下文不漂移。

ALTER TABLE chat_sessions ADD COLUMN pinned BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX idx_chat_sessions_pinned ON chat_sessions(scene_id, pinned) WHERE pinned = true;
