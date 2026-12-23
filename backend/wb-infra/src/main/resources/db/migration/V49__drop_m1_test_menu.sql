-- 清理：删除 M0/M1 搭建期的连通性测试菜单（指向不存在的 system/m1/index，无实际功能）
DELETE FROM sys_menu WHERE menu_id = 1016;
