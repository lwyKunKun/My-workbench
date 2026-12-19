-- V3：AI 对话闭环（阶段 2）—— 会话 / 消息 / 工具调用

CREATE TABLE chat_sessions (
    id         VARCHAR(64) PRIMARY KEY,
    scene_id   VARCHAR(64) NOT NULL,
    title      VARCHAR(256) NOT NULL,
    status     VARCHAR(16)  NOT NULL DEFAULT 'active',   -- active / archived
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_sessions_scene ON chat_sessions(scene_id, updated_at DESC);

CREATE TABLE chat_messages (
    id              BIGSERIAL PRIMARY KEY,
    session_id      VARCHAR(64) NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role            VARCHAR(16) NOT NULL,                  -- user / assistant / system
    content         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, id);

-- 工具调用记录（阶段 2 只建表；阶段 3 权限门接入时开始写入——写类工具必须先过审批）
CREATE TABLE tool_invocations (
    id          BIGSERIAL PRIMARY KEY,
    session_id  VARCHAR(64) NOT NULL,
    message_id  BIGINT REFERENCES chat_messages(id),
    tool_name   VARCHAR(128) NOT NULL,
    args_json   JSONB,
    result_text TEXT,
    status      VARCHAR(16)  NOT NULL DEFAULT 'ok',      -- ok / denied / error
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tool_invocations_session ON tool_invocations(session_id, id);
