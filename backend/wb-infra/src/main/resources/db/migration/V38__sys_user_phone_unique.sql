-- 手机号：非空时唯一（空串可多条）
CREATE UNIQUE INDEX IF NOT EXISTS uk_sys_user_phonenumber
    ON sys_user (phonenumber)
    WHERE phonenumber IS NOT NULL AND btrim(phonenumber) <> '' AND del_flag = '0';
