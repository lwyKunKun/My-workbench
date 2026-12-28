-- 阅读模块书架（PostgreSQL 为唯一真源，初始由 Obsidian 书籍list 一次性导入后独立维护）
CREATE TABLE IF NOT EXISTS pw_book (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title VARCHAR(200) NOT NULL,                 -- 书名
  author VARCHAR(200) NOT NULL DEFAULT '',     -- 作者
  status VARCHAR(16) NOT NULL DEFAULT '想读',   -- 想读 / 在读 / 已读完
  total_page INTEGER NOT NULL DEFAULT 0,       -- 总页数（0 表示未知）
  current_page INTEGER NOT NULL DEFAULT 0,     -- 当前页码
  start_date DATE,                             -- 开始/加入书架日期
  end_date DATE,                               -- 读完日期
  cover VARCHAR(1000) NOT NULL DEFAULT '',     -- 封面图片 URL
  tags VARCHAR(500) NOT NULL DEFAULT '',       -- 标签，逗号分隔（导入时剔除通用标记 books）
  source_path VARCHAR(300),                    -- 导入来源文件名（书籍list 下的 xxx.md），手动新增为 NULL
  create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  update_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uk_pw_book_source UNIQUE (source_path),  -- PG 唯一约束允许多个 NULL，天然防重复导入
  CONSTRAINT chk_pw_book_status CHECK (status IN ('想读', '在读', '已读完')),
  CONSTRAINT chk_pw_book_page CHECK (total_page >= 0 AND current_page >= 0)
);
CREATE INDEX IF NOT EXISTS idx_pw_book_status ON pw_book (status);
CREATE INDEX IF NOT EXISTS idx_pw_book_title ON pw_book (title);
