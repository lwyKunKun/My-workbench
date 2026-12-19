-- V8：场景技能标签（场景头右侧的胶囊，来源旧 scenarios/*.json 的 skills 字段）

ALTER TABLE scenes ADD COLUMN skills JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE scenes SET skills='["派单","分诊","权限判定"]'::jsonb WHERE id='command';
UPDATE scenes SET skills='["Vue 3.5","Element Plus","租户与菜单权限","Pinia 3","表格筛选与批量操作"]'::jsonb WHERE id='edu-admin';
UPDATE scenes SET skills='["Vue 3","Element Plus","直播课堂 RTC","排课与消课","Mock 数据"]'::jsonb WHERE id='edu-teacher';
UPDATE scenes SET skills='["Vue 3.5","Element Plus","交付管理","排课","评价记录"]'::jsonb WHERE id='edu-delivery';
UPDATE scenes SET skills='["Vue 3.5","Element Plus","校区运营","排课","报表与筛选"]'::jsonb WHERE id='edu-campus';
UPDATE scenes SET skills='["Vue 3","Element Plus","学习流程","音频与音标","Mock 与接口联调"]'::jsonb WHERE id='edu-student';
UPDATE scenes SET skills='["灵感捕获","回顾归类","转交对口"]'::jsonb WHERE id='ideas';
UPDATE scenes SET skills='["股票","交易记录","仓位管理","复盘","风险控制"]'::jsonb WHERE id='invest';
UPDATE scenes SET skills='["知识管理","概念卡","来源摘要","投资方法论","lint","query"]'::jsonb WHERE id='llmwiki';
UPDATE scenes SET skills='["目标管理","择偶复盘","标准修订"]'::jsonb WHERE id='partner';
UPDATE scenes SET skills='["读书笔记","摘录","稍后读","书评"]'::jsonb WHERE id='reading';
UPDATE scenes SET skills='["周报","复盘","目标管理","经验沉淀"]'::jsonb WHERE id='review';
UPDATE scenes SET skills='["游泳","训练计划","配速记录","恢复"]'::jsonb WHERE id='sport';
UPDATE scenes SET skills='["前端","React","TypeScript","代码评审","性能优化"]'::jsonb WHERE id='work';
UPDATE scenes SET skills='["票据管理","发票管理","费用归档"]'::jsonb WHERE id='wuyefei';
