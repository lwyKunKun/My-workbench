-- V32：想法库排到操作留痕之后；恢复固定模板顺序
-- 固定模板（不可被新面板插队/改序）：
--   0 身份卡 identity
--   1 项目信息 memory
--   2 索引 indexmap
--   3 常驻会话 harness
--   4 体检 health
--   5 操作留痕 actlog
-- 其后才是场景扩展面板（想法库 ideas 等）

UPDATE panels SET sort_order = 0 WHERE scene_id = 'ideas' AND type = 'identity';
UPDATE panels SET sort_order = 1 WHERE scene_id = 'ideas' AND type = 'memory';
UPDATE panels SET sort_order = 2 WHERE scene_id = 'ideas' AND type = 'indexmap';
UPDATE panels SET sort_order = 3 WHERE scene_id = 'ideas' AND type = 'harness';
UPDATE panels SET sort_order = 4 WHERE scene_id = 'ideas' AND type = 'health';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'ideas' AND type = 'actlog';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'ideas' AND type = 'ideas';
