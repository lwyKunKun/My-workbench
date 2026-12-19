-- V11：阅读场景面板重排 —— 一排 4 个：身份卡 / 项目信息 / 索引 / AI·阅读；
-- 体检、书架、操作留痕依次靠后。col 清空走纯流式，避免显式列定位与流式混排错乱。

UPDATE panels SET col = NULL, sort_order = 0 WHERE scene_id = 'reading' AND type = 'identity';
UPDATE panels SET col = NULL, sort_order = 1 WHERE scene_id = 'reading' AND type = 'memory';
UPDATE panels SET col = NULL, sort_order = 2 WHERE scene_id = 'reading' AND type = 'indexmap';
UPDATE panels SET col = NULL, sort_order = 3 WHERE scene_id = 'reading' AND type = 'harness';
UPDATE panels SET col = NULL, sort_order = 4 WHERE scene_id = 'reading' AND type = 'health';
UPDATE panels SET sort_order = 5 WHERE scene_id = 'reading' AND type = 'bookshelf';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'reading' AND type = 'actlog';
