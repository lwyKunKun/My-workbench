-- V16：命令场景最终排序 —— 身份卡插入后保持「AI 会话统一第 4 格」：
-- 身份卡 / 场景记忆 / 待办 / AI·命令 / 修改权分档 / 仪表盘 / 设置 / 操作留痕

UPDATE panels SET sort_order = 0 WHERE scene_id = 'command' AND panel_key = 'cmd-identity';
UPDATE panels SET sort_order = 1 WHERE scene_id = 'command' AND type = 'memory';
UPDATE panels SET sort_order = 2 WHERE scene_id = 'command' AND type = 'todo';
UPDATE panels SET sort_order = 3 WHERE scene_id = 'command' AND type = 'harness';
UPDATE panels SET sort_order = 4 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'settings';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'actlog';
