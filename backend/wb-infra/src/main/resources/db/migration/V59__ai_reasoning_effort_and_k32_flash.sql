-- 思考力度多档可配置（none/low/medium/high，按功能绑定管理）+ 模型库新增 K3.2 Flash
-- 说明：保留原 disable_thinking 列做向后兼容（reasoning_effort='none' 时同步为 '1'）。

ALTER TABLE pw_ai_feature_binding ADD COLUMN IF NOT EXISTS reasoning_effort VARCHAR(16);
COMMENT ON COLUMN pw_ai_feature_binding.reasoning_effort IS '思考力度(none/low/medium/high，NULL=跟随模型默认；Kimi 用 reasoning_effort 参数，none 时温度自动用 0.6)';

-- 存量已开启 disable_thinking='1' 的绑定回填为 none，保证旧配置语义一致（幂等）
UPDATE pw_ai_feature_binding
SET reasoning_effort = 'none'
WHERE disable_thinking = '1' AND reasoning_effort IS NULL;

-- 模型库新增 Kimi K3.2 Flash（1M 上下文，速度快；建议在使用它的功能上将思考力度设为 low）
INSERT INTO pw_ai_model (model_type, provider_code, model_key, display_name, spec, status, sort_order, remark, create_by, create_time)
SELECT 'chat', 'kimi', 'k3.2-flash', 'Kimi K3.2 Flash', '{"temperature":1.0,"maxTokens":8192,"supportsToolCalling":true}', '0', 4,
       'K3.2 Flash 速度型模型（1M 上下文，支持工具）；在功能绑定将思考力度设为 low 时响应最快最稳', 'seed', now()
WHERE EXISTS (SELECT 1 FROM pw_ai_provider WHERE code = 'kimi')
  AND NOT EXISTS (
      SELECT 1 FROM pw_ai_model WHERE provider_code = 'kimi' AND model_type = 'chat' AND model_key = 'k3.2-flash'
  );
