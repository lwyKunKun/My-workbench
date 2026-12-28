-- 物业费档案：空文件夹登记（OSS 无真实目录概念，空目录落库；有文件的目录由对象键推导）
CREATE TABLE IF NOT EXISTS pw_property_fee_dir (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- 「物业费/」前缀内的相对路径（如 2027、2026/水费），段只允许中文/数字/字母/-/_，最多 4 段
  dir_path VARCHAR(200) NOT NULL,
  create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uk_property_fee_dir UNIQUE (dir_path)
);
