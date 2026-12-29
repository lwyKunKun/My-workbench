-- 网页收藏后台子菜单改名为「收藏管理」，与目录「网页收藏」形成「网页收藏 → 收藏管理」层级（对齐「任务 → 任务管理」命名）
UPDATE sys_menu SET menu_name = '收藏管理', remark = '网页收藏增删改、分类与书签导入（管理后台）', update_time = now()
WHERE menu_id = 2111;
