-- V7：用户体系（角色制 + JWT）
-- 设计：场景/记忆/面板 = 共享结构（不按用户隔离）；
--       会话/想法/留痕 = 个人数据（user 只看自己，admin 看全部）

CREATE TABLE users (
    id           BIGSERIAL PRIMARY KEY,
    username     VARCHAR(64) UNIQUE NOT NULL,
    password_hash VARCHAR(128) NOT NULL,          -- BCrypt
    role         VARCHAR(16) NOT NULL DEFAULT 'user',  -- admin / user
    display_name VARCHAR(64),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 首个注册用户自动成为 admin（不硬编码默认密码）

-- 个人数据归属
ALTER TABLE chat_sessions ADD COLUMN user_id BIGINT REFERENCES users(id);
ALTER TABLE ideas         ADD COLUMN user_id BIGINT REFERENCES users(id);
ALTER TABLE act_logs      ADD COLUMN user_id BIGINT REFERENCES users(id);

CREATE INDEX idx_chat_sessions_user ON chat_sessions(user_id);
CREATE INDEX idx_ideas_user         ON ideas(user_id);
CREATE INDEX idx_act_logs_user      ON act_logs(user_id);
