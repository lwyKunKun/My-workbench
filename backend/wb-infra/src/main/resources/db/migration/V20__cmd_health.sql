-- V20：命令场景补「体检」面板（旧 command.json 漏配的第三块），并统一排序：
-- 身份卡 0 / 场景记忆 1 / 待办 2 / AI·命令 3 / 体检 4 / 修改权分档 5 / 仪表盘 6 / 设置 7 / 操作留痕 8
-- （与其他场景一致：AI 会话后紧跟体检，操作留痕收尾）

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES ('command', 'cmd-health', '体检', '这个场景的', 'health', NULL, NULL, 1, NULL, '{}', 4)
ON CONFLICT DO NOTHING;

UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'settings';
UPDATE panels SET sort_order = 8 WHERE scene_id = 'command' AND type = 'actlog';
