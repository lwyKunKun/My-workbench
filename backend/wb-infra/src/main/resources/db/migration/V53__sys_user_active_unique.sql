-- 软删除用户释放登录名（对齐 existsByUserNameAndDelFlag 语义）：仅对未删除记录做 user_name 唯一约束
ALTER TABLE sys_user DROP CONSTRAINT IF EXISTS uk_sys_user_name;
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_name_active ON sys_user (user_name) WHERE del_flag = '0';
