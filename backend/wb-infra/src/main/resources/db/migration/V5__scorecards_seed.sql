-- V5：评分卡表 + command 场景的仪表盘/设置面板

-- 评分卡（旧 partner/评分卡.json 结构对齐：hard/red/bonus 原样 jsonb）
CREATE TABLE scorecards (
    id         BIGSERIAL PRIMARY KEY,
    name       VARCHAR(128) NOT NULL,
    hard_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
    red_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
    bonus_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- command（指挥台）补两块全局面板：仪表盘 + 设置
INSERT INTO panels (scene_id, panel_key, title, sub, type, col, row, w, h, config_json, sort_order)
VALUES
('command', 'wb-dashboard', '仪表盘', '全局运行状态', 'dashboard', 1, 1, 2, 3, '{}', 90),
('command', 'wb-settings',  '设置',   '模型与仓库',     'settings', 3, 1, 2, 3, '{}', 91)
ON CONFLICT DO NOTHING;
