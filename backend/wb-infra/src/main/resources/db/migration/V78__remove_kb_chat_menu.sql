-- V78：知识问答归工作台（/ 首页即对话），删除管理后台重复菜单
DELETE FROM sys_menu WHERE parent_id = 127;
DELETE FROM sys_menu WHERE menu_id = 127;
