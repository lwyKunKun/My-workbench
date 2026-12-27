-- GitHub 仓库作者更新监控：仓库级订阅/游标字段 + 全局监控配置（append-only）
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS watch_enabled CHAR(1) NOT NULL DEFAULT '1';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS watch_events VARCHAR(32) NOT NULL DEFAULT 'commit,release';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS baseline_done CHAR(1) NOT NULL DEFAULT '0';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_commit_sha VARCHAR(64) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_commit_message VARCHAR(500) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_commit_at TIMESTAMPTZ;
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_commit_url VARCHAR(500) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_release_tag VARCHAR(128) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_release_name VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS last_release_url VARCHAR(500) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS etag_commits VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE pw_github_repo ADD COLUMN IF NOT EXISTS etag_releases VARCHAR(255) NOT NULL DEFAULT '';

COMMENT ON COLUMN pw_github_repo.watch_enabled IS '是否纳入作者更新自动巡检(1是 0否)';
COMMENT ON COLUMN pw_github_repo.watch_events IS '订阅事件类型，逗号分隔(commit提交 release发版)';
COMMENT ON COLUMN pw_github_repo.baseline_done IS '是否已建立首次静默基线(1是 0否)';

CREATE TABLE IF NOT EXISTS pw_github_watch_config (
    id                INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled           CHAR(1) NOT NULL DEFAULT '1',
    interval_minutes  INTEGER NOT NULL DEFAULT 10,
    github_token      VARCHAR(255) NOT NULL DEFAULT '',
    webhook_url       VARCHAR(512) NOT NULL DEFAULT '',
    webhook_secret    VARCHAR(128) NOT NULL DEFAULT '',
    last_check_time   TIMESTAMPTZ,
    last_status       VARCHAR(500) DEFAULT '',
    update_time       TIMESTAMPTZ
);
COMMENT ON TABLE pw_github_watch_config IS 'GitHub 项目作者更新监控全局配置（单行 id=1）';
COMMENT ON COLUMN pw_github_watch_config.github_token IS '可选 GitHub PAT，仅存库不回显明文；配置后限额提升至 5000 次/小时并支持私有仓库';

INSERT INTO pw_github_watch_config (id, enabled, interval_minutes, last_status, update_time)
VALUES (1, '1', 10, '尚未执行过巡检', now())
ON CONFLICT (id) DO NOTHING;
