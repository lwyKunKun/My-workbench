-- 控制台移入管理后台菜单：挂在「系统监控」（menu_id=2）下第一位，绝对路径指向已有路由 /admin/dashboard
-- 密码箱在管理后台「安全 → 密码箱」（menu_id=130，/admin/security/vault）已有入口，直接复用不重复新增
INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2109, '控制台', 2, 0, '/admin/dashboard', 'dashboard/index', NULL, 'Console', 1, 0, 'C', '0', '0', '', 'dashboard', 'admin', now(), '服务器与运行状态总览（从工作台侧栏迁入）'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2109)
  AND NOT EXISTS (SELECT 1 FROM sys_menu WHERE parent_id = 2 AND menu_name = '控制台');

SELECT setval(pg_get_serial_sequence('sys_menu', 'menu_id'), GREATEST((SELECT MAX(menu_id) FROM sys_menu), 1));
