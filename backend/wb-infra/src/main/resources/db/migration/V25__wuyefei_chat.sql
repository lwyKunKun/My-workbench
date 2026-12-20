-- V25：物业费场景补「AI·物业费」常驻会话面板
-- （上次删除还原时漏建——当时只重建了身份卡/项目信息/索引/操作留痕 4 块）
-- 排序：身份卡 0 / 项目信息 1 / 索引 2 / AI·物业费 3 / 操作留痕 4

INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES ('wuyefei', 'wuyefei-chat', 'AI·物业费', '常驻会话', 'harness', NULL, NULL, 1, NULL, '{}', 3)
ON CONFLICT DO NOTHING;

UPDATE panels SET sort_order = 4 WHERE scene_id = 'wuyefei' AND type = 'actlog';
