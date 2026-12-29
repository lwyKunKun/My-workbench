-- 网页收藏 AI 能力：原文标题字段（翻译后保留外文原标题便于对照与搜索）+「网页收藏整理」功能默认模型绑定
ALTER TABLE pw_bookmark ADD COLUMN IF NOT EXISTS origin_title VARCHAR(300) NOT NULL DEFAULT '';
COMMENT ON COLUMN pw_bookmark.origin_title IS '外文原标题（AI 翻译后保留原文，主标题 title 显示中文译名）';

-- 默认绑定到已配置的 Kimi K3.2 Flash（关闭思考，快速输出 JSON）；若该模型不存在则回退绑定任一启用中的 chat 模型
INSERT INTO pw_ai_feature_binding (feature_code, model_id, reasoning_effort, disable_thinking, create_by, create_time)
SELECT 'bookmark_organize', m.id, 'none', '1', 'seed', now()
FROM pw_ai_model m
WHERE m.model_key = 'k3.2-flash' AND m.model_type = 'chat' AND m.status = '0'
  AND NOT EXISTS (SELECT 1 FROM pw_ai_feature_binding b WHERE b.feature_code = 'bookmark_organize');

INSERT INTO pw_ai_feature_binding (feature_code, model_id, reasoning_effort, disable_thinking, create_by, create_time)
SELECT 'bookmark_organize', m.id, 'none', '1', 'seed', now()
FROM pw_ai_model m
WHERE m.model_type = 'chat' AND m.status = '0'
  AND NOT EXISTS (SELECT 1 FROM pw_ai_feature_binding b WHERE b.feature_code = 'bookmark_organize')
ORDER BY m.id
LIMIT 1;
