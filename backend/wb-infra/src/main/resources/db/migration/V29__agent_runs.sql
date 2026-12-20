-- V29：主动型 Agent 运行留痕（无头运行 / 定时巡检 / 手动触发）

CREATE TABLE agent_runs (
    id          BIGSERIAL PRIMARY KEY,
    scene_id    VARCHAR(64) NOT NULL,
    trigger     VARCHAR(32) NOT NULL,   -- manual / schedule / event
    task        TEXT NOT NULL,
    status      VARCHAR(16) NOT NULL,  -- running / ok / error
    result_text TEXT,
    session_id  VARCHAR(64),
    error_msg   TEXT,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE INDEX idx_agent_runs_scene ON agent_runs(scene_id, started_at DESC);
CREATE INDEX idx_agent_runs_started ON agent_runs(started_at DESC);
