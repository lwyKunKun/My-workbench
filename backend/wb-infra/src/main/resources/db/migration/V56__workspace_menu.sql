-- 工作台菜单入口：后台侧栏开放对话工作台（/admin 默认入口，2026-12-26 双布局上线）
-- 目录「工作台」置顶（order_num=0），子菜单「AI 工作台」绝对路径指向 /admin 索引
INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 16, '工作台', 0, 0, 'workspace', NULL, NULL, NULL, 1, 0, 'M', '0', '0', '', 'terminal', 'admin', now(), '对话工作台入口目录'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 16);

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2107, 'AI 工作台', 16, 1, '/admin', NULL, NULL, NULL, 1, 0, 'C', '0', '0', '', 'terminal', 'admin', now(), '跳转 /admin 对话工作台（双布局默认入口）'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2107);
