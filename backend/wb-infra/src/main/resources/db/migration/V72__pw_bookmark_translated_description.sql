-- 备注描述中文译名：description 始终保留原文，translated_description 存中文译名并展示在下方
ALTER TABLE pw_bookmark
  ADD COLUMN IF NOT EXISTS translated_description VARCHAR(1000) NOT NULL DEFAULT '';

COMMENT ON COLUMN pw_bookmark.description IS '备注/网页原描述（始终保留原文，不被翻译覆盖）';
COMMENT ON COLUMN pw_bookmark.translated_description IS '备注中文译名，展示在原描述下方；无译名则为空';
