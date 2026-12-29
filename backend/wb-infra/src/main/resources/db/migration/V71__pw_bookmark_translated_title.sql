-- 网页收藏标题语义纠正：title 始终保留原标题；中文译名单独存 translated_title，展示在原标题下方
-- 先把 V70 期间「title=译名、origin_title=原文」的存量数据对调，再重命名列

UPDATE pw_bookmark
SET title = origin_title,
    origin_title = title
WHERE origin_title IS NOT NULL
  AND btrim(origin_title) <> '';

ALTER TABLE pw_bookmark RENAME COLUMN origin_title TO translated_title;

COMMENT ON COLUMN pw_bookmark.title IS '原网页标题（始终保留原文，不被翻译覆盖）';
COMMENT ON COLUMN pw_bookmark.translated_title IS 'AI 中文译名，展示在原标题下方；无译名则为空';
