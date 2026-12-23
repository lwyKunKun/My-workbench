-- 提示词类型/来源改走字典（幂等种子，可在字典管理里维护）

INSERT INTO sys_dict_type (dict_name, dict_type, sort, status, remark, create_by, create_time)
SELECT '提示词类型', 'prompt_type', 0, '0', '提示词的类型下拉', 'seed', now()
WHERE NOT EXISTS (SELECT 1 FROM sys_dict_type WHERE dict_type = 'prompt_type');

INSERT INTO sys_dict_data (dict_type, dict_label, dict_value, sort, status, create_by, create_time)
SELECT v.dict_type, v.dict_label, v.dict_value, v.sort, '0', 'seed', now()
FROM (VALUES
    ('prompt_type', '文本', 'text',  1),
    ('prompt_type', '图像', 'image', 2),
    ('prompt_type', '视频', 'video', 3),
    ('prompt_type', '代码', 'code',  4)
) AS v(dict_type, dict_label, dict_value, sort)
WHERE NOT EXISTS (
    SELECT 1 FROM sys_dict_data d WHERE d.dict_type = 'prompt_type' AND d.dict_value = v.dict_value
);

INSERT INTO sys_dict_type (dict_name, dict_type, sort, status, remark, create_by, create_time)
SELECT '提示词来源', 'prompt_source', 0, '0', '提示词的来源下拉', 'seed', now()
WHERE NOT EXISTS (SELECT 1 FROM sys_dict_type WHERE dict_type = 'prompt_source');

INSERT INTO sys_dict_data (dict_type, dict_label, dict_value, sort, status, create_by, create_time)
SELECT v.dict_type, v.dict_label, v.dict_value, v.sort, '0', 'seed', now()
FROM (VALUES
    ('prompt_source', '原创', 'original', 1),
    ('prompt_source', '收集', 'collected', 2)
) AS v(dict_type, dict_label, dict_value, sort)
WHERE NOT EXISTS (
    SELECT 1 FROM sys_dict_data d WHERE d.dict_type = 'prompt_source' AND d.dict_value = v.dict_value
);
