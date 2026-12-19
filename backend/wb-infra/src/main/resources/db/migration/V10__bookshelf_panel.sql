-- V10：阅读场景补「书架」面板（数据来自书条目目录）

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES ('reading', 'reading-bookshelf', '书架', '在读 · 想读 · 已读完', 'bookshelf', NULL, NULL, 2, NULL, '{}', 120)
ON CONFLICT DO NOTHING;
