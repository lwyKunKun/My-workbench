-- 网页收藏模块：分类目录 + 网页书签（数据库 PostgreSQL 为唯一真源）
-- 删除分类时外键 ON DELETE SET NULL 自动将所属网页归入「未分类」，不连带删除网页数据
CREATE TABLE IF NOT EXISTS pw_bookmark_category (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  update_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uk_pw_bookmark_category_name UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS pw_bookmark (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id INTEGER,
  title VARCHAR(300) NOT NULL,
  url VARCHAR(2000) NOT NULL,
  favicon VARCHAR(2000) NOT NULL DEFAULT '',
  description VARCHAR(1000) NOT NULL DEFAULT '',
  tags VARCHAR(500) NOT NULL DEFAULT '',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  open_count INTEGER NOT NULL DEFAULT 0,
  last_open_time TIMESTAMPTZ,
  create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  update_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_pw_bookmark_category FOREIGN KEY (category_id)
    REFERENCES pw_bookmark_category(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pw_bookmark_category ON pw_bookmark (category_id);
CREATE INDEX IF NOT EXISTS idx_pw_bookmark_open_count ON pw_bookmark (open_count DESC);
