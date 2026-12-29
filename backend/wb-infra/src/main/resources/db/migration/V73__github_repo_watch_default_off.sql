-- 新增收藏仓库默认不监控：列默认值 1 → 0（已有行不改）
ALTER TABLE pw_github_repo ALTER COLUMN watch_enabled SET DEFAULT '0';
COMMENT ON COLUMN pw_github_repo.watch_enabled IS '是否纳入作者更新自动巡检(1是 0否；新增默认 0)';
