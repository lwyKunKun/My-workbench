-- 供应商新模型监控与推送：上新记录表 + 单行巡检配置表
-- 状态 status：baseline（首次基线收录的存量未接入模型，不推送，可在面板一键入库）
--            / new（基线后新发现的新发布模型，触发推送）/ imported（已加入模型库）/ ignored（已忽略，不再推送）
-- read_flag：0=未读（进右上角铃铛红点与刷新注水），1=已读

CREATE TABLE IF NOT EXISTS pw_ai_model_release (
    id BIGSERIAL PRIMARY KEY,
    provider_code VARCHAR(32) NOT NULL,
    model_key VARCHAR(128) NOT NULL,
    display_name VARCHAR(128) NOT NULL DEFAULT '',
    context_length INTEGER,
    ability_summary VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'new',
    read_flag VARCHAR(1) NOT NULL DEFAULT '1',
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ,
    CONSTRAINT uk_ai_model_release UNIQUE (provider_code, model_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_model_release_status ON pw_ai_model_release (status, read_flag);
CREATE INDEX IF NOT EXISTS idx_ai_model_release_read ON pw_ai_model_release (read_flag, first_seen_at DESC);

COMMENT ON TABLE pw_ai_model_release IS '供应商新模型发现记录（/models 巡检比对产生，唯一约束防重复推送）';

-- 单行监控配置（固定 id=1）
CREATE TABLE IF NOT EXISTS pw_ai_model_watch_config (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled VARCHAR(1) NOT NULL DEFAULT '1',
    interval_hours INTEGER NOT NULL DEFAULT 6,
    provider_codes VARCHAR(255) NOT NULL DEFAULT '',
    baselined_providers VARCHAR(255) NOT NULL DEFAULT '',
    webhook_url VARCHAR(512) NOT NULL DEFAULT '',
    webhook_secret VARCHAR(128) NOT NULL DEFAULT '',
    last_check_time TIMESTAMPTZ,
    last_status VARCHAR(500) NOT NULL DEFAULT '',
    update_time TIMESTAMPTZ
);

COMMENT ON TABLE pw_ai_model_watch_config IS '模型上新监控配置（单行 id=1）';
COMMENT ON COLUMN pw_ai_model_watch_config.baselined_providers IS '已完成首次基线静默收录的供应商编码（逗号分隔），避免首次存量模型触发推送刷屏';

-- 初始化默认配置行：默认开启、每 6 小时巡检一次，默认勾选全部启用中的 openai-chat 供应商
INSERT INTO pw_ai_model_watch_config (id, enabled, interval_hours, provider_codes, last_status)
SELECT 1, '1', 6,
       COALESCE((SELECT string_agg(code, ',' ORDER BY sort_order) FROM pw_ai_provider WHERE protocol = 'openai-chat' AND status = '0'), ''),
       '尚未执行过巡检'
WHERE NOT EXISTS (SELECT 1 FROM pw_ai_model_watch_config WHERE id = 1);
