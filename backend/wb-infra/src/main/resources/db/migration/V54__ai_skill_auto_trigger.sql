-- AI Skill 增加「主对话自动触发」开关列（对齐 personal-work V33）
ALTER TABLE pw_ai_skill
    ADD COLUMN IF NOT EXISTS auto_trigger BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN pw_ai_skill.auto_trigger IS '是否参与主对话自动触发目录(关闭后仅供功能按钮按名称读取)';
