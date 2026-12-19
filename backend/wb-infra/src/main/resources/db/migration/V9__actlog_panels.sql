-- V9：给全部场景补「操作留痕」面板（旧系统场景详情页标配；
-- 渲染器 PanelRegistry 的 actlog 类型阶段 1 就绪，但导入的 74 个旧面板里没有这种类型）

INSERT INTO panels (scene_id, panel_key, title, sub, type, config_json, sort_order)
SELECT s.id, s.id || '-actlog', '操作留痕', '这个场景发生过的一切', 'actlog', '{}', 200
FROM scenes s
WHERE NOT EXISTS (
    SELECT 1 FROM panels p WHERE p.scene_id = s.id AND p.type = 'actlog'
);
