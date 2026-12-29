-- V76：删除场景 OS 登录用户表 users（管理后台只用 sys_user）
DROP TABLE IF EXISTS users CASCADE;
