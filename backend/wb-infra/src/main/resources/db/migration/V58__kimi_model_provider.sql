-- 模型中心接入 Kimi（Kimi For Coding OpenAI 兼容端点），与 DeepSeek 多供应商共存
-- 约定（同 V41）：credential_key 只存环境变量引用 env:XXX，绝不写密钥明文。

-- 1) Kimi 供应商（幂等播种）
INSERT INTO pw_ai_provider (code, display_name, protocol, base_url, credential_key, status, sort_order, remark, create_by, create_time)
SELECT 'kimi', 'Kimi', 'openai-chat', 'https://api.kimi.com/coding/v1', 'env:KIMI_API_KEY', '0', 5,
       'Kimi For Coding 端点；temperature 须为 1，密钥取环境变量 KIMI_API_KEY', 'seed', now()
WHERE NOT EXISTS (SELECT 1 FROM pw_ai_provider WHERE code = 'kimi');

-- 2) 修正 DeepSeek 供应商密钥引用：WB_LLM_API_KEY 可能已被全局默认端点切给其他厂商，
--    DeepSeek 官方密钥应引用独立的 DEEPSEEK_API_KEY（仅修正仍为旧引用的行，不覆盖用户手改配置）
UPDATE pw_ai_provider
SET credential_key = 'env:DEEPSEEK_API_KEY',
    remark = 'OpenAI 兼容协议；真实密钥走环境变量 DEEPSEEK_API_KEY',
    update_time = now()
WHERE code = 'deepseek' AND credential_key = 'env:WB_LLM_API_KEY';

-- 3) Kimi 对话模型：k3（推荐，响应快/推理短，适合短评与工具调用）+ kimi-for-coding（订阅默认模型名）
INSERT INTO pw_ai_model (model_type, provider_code, model_key, display_name, spec, status, sort_order, remark, create_by, create_time)
SELECT 'chat', 'kimi', 'k3', 'Kimi K3', '{"temperature":1.0,"maxTokens":8192,"supportsToolCalling":true}', '0', 5,
       'Kimi K3，推理开销小、支持工具调用，推荐用于报告点评与日常对话', 'seed', now()
WHERE NOT EXISTS (
    SELECT 1 FROM pw_ai_model WHERE provider_code = 'kimi' AND model_type = 'chat' AND model_key = 'k3'
);

INSERT INTO pw_ai_model (model_type, provider_code, model_key, display_name, spec, status, sort_order, remark, create_by, create_time)
SELECT 'chat', 'kimi', 'kimi-for-coding', 'Kimi For Coding', '{"temperature":1.0,"maxTokens":8192,"supportsToolCalling":true}', '0', 6,
       'Kimi For Coding 默认模型名；推理偏长，短章节短评更推荐 k3', 'seed', now()
WHERE NOT EXISTS (
    SELECT 1 FROM pw_ai_model WHERE provider_code = 'kimi' AND model_type = 'chat' AND model_key = 'kimi-for-coding'
);
