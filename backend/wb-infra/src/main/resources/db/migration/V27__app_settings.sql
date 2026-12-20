-- V27：应用设置表（KV）——LLM 模型/端点/Key 的运行时覆盖配置
-- 有覆盖值时用覆盖，否则回落到环境变量默认（启动时的 Spring AI 配置）

CREATE TABLE app_settings (
    key        VARCHAR(64) PRIMARY KEY,
    value      TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
