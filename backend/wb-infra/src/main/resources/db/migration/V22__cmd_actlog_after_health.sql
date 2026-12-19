-- V22：命令场景顺序微调 —— 体检后面紧跟操作留痕：
-- 身份卡 0 / 场景记忆 1 / 索引 2 / AI·命令 3 / 体检 4 / 操作留痕 5 / 待办 6 / 修改权分档 7 / 仪表盘 8 / 设置 9

UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'actlog';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'todo';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 8 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 9 WHERE scene_id = 'command' AND type = 'settings';
