-- V12：阅读场景操作留痕紧跟体检（体检 → 操作留痕 → 书架）

UPDATE panels SET sort_order = 5 WHERE scene_id = 'reading' AND type = 'actlog';
UPDATE panels SET sort_order = 6 WHERE scene_id = 'reading' AND type = 'bookshelf';
