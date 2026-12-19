-- V21：命令场景全量定序（V17/V20 的排序撞号，一次钉死）：
-- 身份卡 0 / 场景记忆 1 / 索引 2 / AI·命令 3 / 体检 4 / 待办 5 / 修改权分档 6 / 仪表盘 7 / 设置 8 / 操作留痕 9
-- （与其他场景一致：AI 会话后紧跟体检，操作留痕收尾）

UPDATE panels SET sort_order = 0 WHERE scene_id = 'command' AND type = 'identity';
UPDATE panels SET sort_order = 1 WHERE scene_id = 'command' AND type = 'memory';
UPDATE panels SET sort_order = 2 WHERE scene_id = 'command' AND type = 'indexmap';
UPDATE panels SET sort_order = 3 WHERE scene_id = 'command' AND type = 'harness';
UPDATE panels SET sort_order = 4 WHERE scene_id = 'command' AND type = 'health';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'command' AND type = 'todo';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'command' AND type = 'authority';
UPDATE panels SET sort_order = 7 WHERE scene_id = 'command' AND type = 'dashboard';
UPDATE panels SET sort_order = 8 WHERE scene_id = 'command' AND type = 'settings';
UPDATE panels SET sort_order = 9 WHERE scene_id = 'command' AND type = 'actlog';
