-- V23：分类注册表 —— 分类独立存储，可先建空分类再把场景移进去
-- （语义对齐旧系统 categories.mjs：注册表 + 场景 category 字段派生兜底）

CREATE TABLE categories (
    id         BIGSERIAL PRIMARY KEY,
    name       VARCHAR(64) UNIQUE NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 现有分类入册（与 scenes.category 现值一致）
INSERT INTO categories (name, sort_order) VALUES
('系统', 10),
('工作', 20),
('零散想法', 30),
('投资', 40),
('知识管理', 50),
('感情', 60),
('生活', 70),
('个人成长', 80)
ON CONFLICT (name) DO NOTHING;
