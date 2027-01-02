-- V85：删除后台侧栏「工作台」组下的「AI 工作台」残留入口
-- （根路径 / 即对话工作台，后台内跳 /admin 的重复入口已无意义）
DELETE FROM sys_menu WHERE menu_id = 2107;
