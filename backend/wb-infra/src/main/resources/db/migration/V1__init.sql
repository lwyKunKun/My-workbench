-- V1：阶段 0 最小表结构 —— 场景 / 面板 / 操作留痕
-- 设计对齐旧系统 scenarios/*.json 与 acts/*.jsonl，便于导入对账。

CREATE TABLE scenes (
    id          VARCHAR(64) PRIMARY KEY,
    name        VARCHAR(128) NOT NULL,
    icon        VARCHAR(16),
    category    VARCHAR(64),
    duty        TEXT,
    description TEXT,
    cols        INT  NOT NULL DEFAULT 5,
    sort_order  INT  NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE panels (
    id         BIGSERIAL PRIMARY KEY,
    scene_id   VARCHAR(64) NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    panel_key  VARCHAR(128) NOT NULL,
    title      VARCHAR(128),
    sub        VARCHAR(256),
    type       VARCHAR(32)  NOT NULL,
    col        INT,
    row        INT,
    w          INT,
    h          INT,
    config_json JSONB       NOT NULL DEFAULT '{}'::jsonb,
    sort_order INT          NOT NULL DEFAULT 0
);

CREATE INDEX idx_panels_scene ON panels(scene_id, sort_order);

-- 操作留痕（旧 data/acts/*.jsonl 的库化，阶段 3 导入历史数据）
CREATE TABLE act_logs (
    id       BIGSERIAL PRIMARY KEY,
    ts       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    scene_id VARCHAR(64),
    actor    VARCHAR(32)  NOT NULL,            -- user / system / ai:<角色>
    action   VARCHAR(64)  NOT NULL,            -- 进入场景 / 记想法 / 派单 ...
    target   VARCHAR(256),
    detail   TEXT,
    result   VARCHAR(32)
);

CREATE INDEX idx_act_logs_scene_ts ON act_logs(scene_id, ts DESC);
CREATE INDEX idx_act_logs_action   ON act_logs(action);
