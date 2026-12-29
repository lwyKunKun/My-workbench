-- 控制台移到管理后台侧栏第一位：放进最顶部的分组「工作台」（menu_id=16）并排在 order_num=0（在「AI 工作台」order_num=1 之前）
-- 说明：「AI 工作台」仍保留在第二位，指向 /admin 对话工作台；管理后台默认落地页由前端登录页与后台 Logo 指向 /admin/dashboard 保证
UPDATE sys_menu
SET parent_id = 16, order_num = 0, remark = '管理后台默认首页与第一个菜单项（服务器与运行状态总览）', update_time = now()
WHERE menu_id = 2109;
