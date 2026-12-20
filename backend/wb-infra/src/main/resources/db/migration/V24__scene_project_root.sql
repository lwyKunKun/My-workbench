-- V24：场景绑定的项目目录（真实磁盘目录，如物业费发票、代码仓库）
-- 真实路径由运行时导入器从旧 scenarios/*.json 读入（不进 git）

ALTER TABLE scenes ADD COLUMN project_root TEXT;
