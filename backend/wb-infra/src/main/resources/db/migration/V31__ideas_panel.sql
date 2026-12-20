-- V31：零散想法场景补「想法库」面板（对齐旧系统主面板）

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
SELECT 'ideas', 'ideas-board', '想法库', '序号 · 日期 · 想法 · AI 建议', 'ideas',
       NULL, NULL, 2, NULL, '{}', 6
WHERE NOT EXISTS (
  SELECT 1 FROM panels WHERE scene_id = 'ideas' AND type = 'ideas'
);

-- 想法库放在 AI 之后、体检之前更顺手（可选重排）
UPDATE panels SET sort_order = 4 WHERE scene_id = 'ideas' AND panel_key = 'ideas-board';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'ideas' AND type = 'health';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'ideas' AND type = 'actlog';
