-- 网页收藏管理端迁入管理后台侧栏：独立顶级目录（2110）+ 同名子菜单（2111）合并为平铺菜单项
-- 工作台侧栏「项目与生活 → 网页收藏」（/admin/bookmarks）保留为前台只读展示页
INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2110, '网页收藏', 0, 14, 'bookmark', NULL, NULL, 'BookmarkDir', 1, 0, 'M', '0', '0', '', 'bookmark', 'admin', now(), '网页收藏管理目录'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2110)
  AND NOT EXISTS (SELECT 1 FROM sys_menu WHERE parent_id = 0 AND menu_name = '网页收藏');

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query, route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT 2111, '网页收藏', (SELECT menu_id FROM sys_menu WHERE menu_name = '网页收藏' AND parent_id = 0 AND menu_type = 'M' LIMIT 1),
       1, 'manage', 'bookmark/index', NULL, 'BookmarkManage', 1, 0, 'C', '0', '0', 'bookmark:list', 'bookmark', 'admin', now(), '网页收藏增删改、分类与书签导入（管理后台）'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 2111)
  AND NOT EXISTS (SELECT 1 FROM sys_menu WHERE menu_name = '网页收藏' AND parent_id <> 0);

SELECT setval(pg_get_serial_sequence('sys_menu', 'menu_id'), GREATEST((SELECT MAX(menu_id) FROM sys_menu), 1));
