-- V18：命令场景 AI 会话回到第 4 格（既定规则），待办及之后顺延：
-- 身份卡 0 / 场景记忆 1 / 索引 2 / AI·命令 3 / 待办 4 / 修改权分档 5 / 仪表盘 6 / 设置 7 / 操作留痕 8

UPDATE panels SET sort_order = 3 WHERE scene_id = 'command' AND type = 'harness';
UPDATE panels SET sort_order = 4 WHERE scene_id = 'command' AND type = 'todo';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'settings';
UPDATE panels SET sort_order = 8 WHERE scene_id = 'command' AND type = 'actlog';
