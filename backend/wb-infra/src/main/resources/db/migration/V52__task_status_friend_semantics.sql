-- 对齐 personal-work 任务状态语义：0 待办 / 1 进行中 / 2 已完成（原为 0 未完成 / 1 已完成）
UPDATE pw_task SET status = '2' WHERE status = '1';
COMMENT ON COLUMN pw_task.status IS '0 待办 / 1 进行中 / 2 已完成';
