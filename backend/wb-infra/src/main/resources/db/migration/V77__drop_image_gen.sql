-- V77：下线 AI 绘画（任务表 + 后台菜单 + 功能绑定）
DROP TABLE IF EXISTS pw_image_task CASCADE;

DELETE FROM sys_menu WHERE menu_id IN (12, 134, 136);
DELETE FROM sys_menu WHERE component LIKE 'imagegen%';
DELETE FROM sys_menu WHERE menu_name IN ('AI 绘画', '绘画工作台', '作品画廊');

DELETE FROM pw_ai_feature_binding WHERE feature_code = 'image_generate';
