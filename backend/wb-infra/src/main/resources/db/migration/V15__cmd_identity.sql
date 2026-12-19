-- V15：命令场景补「身份卡」面板（旧 command.json 漏配——15 个场景里唯一缺的；
-- 身份卡文件本身存在 memory/command/身份卡.md）。放第一格。

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES ('command', 'cmd-identity', '身份卡', '每场读的那张卡', 'identity', NULL, NULL, 1, NULL, '{}', -1)
ON CONFLICT DO NOTHING;
