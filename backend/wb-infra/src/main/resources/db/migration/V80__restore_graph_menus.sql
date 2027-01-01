-- V80：对齐 personal-work——「知识图谱 / 图谱规划」入口归管理后台
-- （V79 曾删除；现按原 V34 定义恢复到「思维结构」目录下，工作台不再提供入口）
INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 137, '知识图谱', 10, 2, 'graph', 'knowledge-graph/index', NULL, NULL, 1, 0, 'C', '0', '0', 'graph:list', 'tree-table', 'admin', now(), '主轴树状知识图谱列表'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 137);

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 141, '图谱规划', 10, 3, 'plan', 'knowledge-graph/plan', NULL, NULL, 1, 0, 'C', '0', '0', 'graph:plan:list', 'guide', 'admin', now(), '对话式规划并生成主轴知识图谱'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 141);
