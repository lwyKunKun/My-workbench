-- V26：工具调用留痕加耗时列（阶段 A：agent 工具链追踪）

ALTER TABLE tool_invocations ADD COLUMN IF NOT EXISTS elapsed_ms BIGINT NOT NULL DEFAULT 0;
