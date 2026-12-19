-- V17：命令场景补「索引」面板（同 command.json 漏配的身份卡，文件本身存在）。
-- 插到项目信息之后、待办之前。最终排序：
-- 身份卡 0 / 场景记忆 1 / 索引 2 / 待办 3 / AI·命令 4 / 修改权分档 5 / 仪表盘 6 / 设置 7 / 操作留痕 8

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES ('command', 'cmd-idx', '索引', '场景索引 · 资产索引', 'indexmap', NULL, NULL, 1, NULL, '{}', 2)
ON CONFLICT DO NOTHING;

UPDATE panels SET sort_order = 3 WHERE scene_id = 'command' AND type = 'todo';
UPDATE panels SET sort_order = 4 WHERE scene_id = 'command' AND type = 'harness';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'settings';
UPDATE panels SET sort_order = 8 WHERE scene_id = 'command' AND type = 'actlog';
