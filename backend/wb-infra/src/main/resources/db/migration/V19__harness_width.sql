-- V19：全部 AI 会话面板统一 1 格宽（第 4 格）。
-- command 的旧配置 w=3：第一排前 3 格被占后，3 格宽的面板放不进仅剩的第 4 格，
-- 被挤到下一排（用户看到的「不在索引后面」就是这个）。

UPDATE panels SET w = 1 WHERE type = 'harness';
