-- V75：拆除场景 OS 遗留表（代码已下线，管理后台不依赖这些表）
-- 删除顺序：先子表/引用表，再 scenes；IF EXISTS + CASCADE 兼容半空库

-- 聊天与工具调用
DROP TABLE IF EXISTS tool_invocations CASCADE;
DROP TABLE IF EXISTS chat_messages CASCADE;
DROP TABLE IF EXISTS chat_sessions CASCADE;

-- Agent 无头运行
DROP TABLE IF EXISTS agent_runs CASCADE;

-- 面板（FK → scenes）
DROP TABLE IF EXISTS panels CASCADE;

-- 场景本体
DROP TABLE IF EXISTS scenes CASCADE;

-- 操作留痕 / 权限 / 派单 / 想法 / 分类 / 评分卡 / 导入标记
DROP TABLE IF EXISTS act_logs CASCADE;
DROP TABLE IF EXISTS permission_requests CASCADE;
DROP TABLE IF EXISTS write_logs CASCADE;
DROP TABLE IF EXISTS dispatch_orders CASCADE;
DROP TABLE IF EXISTS ideas CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS scorecards CASCADE;
DROP TABLE IF EXISTS import_marks CASCADE;
