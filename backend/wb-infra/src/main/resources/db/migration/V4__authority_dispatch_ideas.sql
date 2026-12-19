-- V4：权限门 / 写痕 / 派单 / 想法库（阶段 3）

-- 写权限申请（人机共批：agent 发起 → 人批准/拒绝 → 后端执行）
CREATE TABLE permission_requests (
    id         VARCHAR(32) PRIMARY KEY,
    session_id VARCHAR(64),
    scene_id   VARCHAR(64) NOT NULL,
    tool_name  VARCHAR(128) NOT NULL,
    args_json  JSONB,
    rel_path   TEXT,
    tier       VARCHAR(4),                -- A / B / C / E（旧系统五档语义）
    reason     TEXT,                      -- 判定说明（给人和 agent 看）
    status     VARCHAR(16) NOT NULL DEFAULT 'pending',  -- pending / approved / denied / expired
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_perm_session ON permission_requests(session_id, status);
CREATE INDEX idx_perm_pending ON permission_requests(status, created_at DESC);

-- 写痕：所有对记忆仓库的成功写入（含 D 档免批直写）
CREATE TABLE write_logs (
    id            BIGSERIAL PRIMARY KEY,
    ts            TIMESTAMPTZ NOT NULL DEFAULT now(),
    scene_id      VARCHAR(64),
    session_id    VARCHAR(64),
    rel_path      TEXT NOT NULL,
    result        VARCHAR(16) NOT NULL,    -- ok / denied
    bytes         INT,
    permission_id VARCHAR(32)
);

CREATE INDEX idx_write_logs_scene_ts ON write_logs(scene_id, ts DESC);

-- 派单台账（回执并入主表：ack_conclusion/ack_path/acked_at）
CREATE TABLE dispatch_orders (
    hash           VARCHAR(16) PRIMARY KEY,
    topic          VARCHAR(256) NOT NULL,
    from_scene     VARCHAR(64) NOT NULL,
    to_scene       VARCHAR(64) NOT NULL,
    kind           VARCHAR(32) NOT NULL DEFAULT '派单',
    body           TEXT,
    status         VARCHAR(16) NOT NULL DEFAULT 'open',  -- open / acked / closed
    ack_conclusion TEXT,
    ack_path       TEXT,
    acked_at       TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_dispatch_to ON dispatch_orders(to_scene, status);

-- 想法库（旧 ideas 面板的库化）
CREATE TABLE ideas (
    id         BIGSERIAL PRIMARY KEY,
    text       TEXT NOT NULL,
    tags       VARCHAR(256) DEFAULT '',
    status     VARCHAR(16) NOT NULL DEFAULT 'open',  -- open / done / dropped
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
