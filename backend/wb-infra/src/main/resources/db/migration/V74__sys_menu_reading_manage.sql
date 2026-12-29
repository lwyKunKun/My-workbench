-- 阅读书架管理迁入管理后台侧栏（工作台 /admin/life/reading 保留只读展示）
-- 顶级目录「阅读书架」+ 子菜单「书架管理」→ /admin/reading/manage

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2112, '阅读书架', 0, 15, 'reading', NULL, NULL, 'ReadingDir', 1, 0, 'M', '0', '0', '', 'book', 'admin', now(), '阅读书架管理目录'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2112)
  AND NOT EXISTS (SELECT 1 FROM sys_menu WHERE parent_id = 0 AND menu_name = '阅读书架');

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2113, '书架管理',
       (SELECT menu_id FROM sys_menu WHERE menu_name = '阅读书架' AND parent_id = 0 AND menu_type = 'M' LIMIT 1),
       1, 'manage', 'reading/manage', NULL, 'ReadingManage', 1, 0, 'C', '0', '0', 'reading:list', 'book', 'admin', now(),
       '书架书目增删改、进度打卡（管理后台）'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2113)
  AND NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_name = '书架管理' AND parent_id <> 0);

SELECT setval(pg_get_serial_sequence('sys_menu', 'menu_id'), GREATEST((SELECT MAX(menu_id) FROM sys_menu), 1));
