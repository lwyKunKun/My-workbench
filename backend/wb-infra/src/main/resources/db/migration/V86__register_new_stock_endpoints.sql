-- V86：台账登记 v3.11.4 新增/重构端点（消除「新增/未知函数待评估」标记）
INSERT INTO pw_stock_datasource_endpoint (func_name, skill_section, java_file, java_method, title, followed, ported_version)
SELECT 'dragon_tiger_board', '§3.5', 'EastmoneyExtClient.java', 'dragonTigerBoard',
       '龙虎榜聚合(含按原因拆分 boards 与机构净额)', '1', 'v3.11.4'
WHERE NOT EXISTS (SELECT 1 FROM pw_stock_datasource_endpoint WHERE func_name = 'dragon_tiger_board');

INSERT INTO pw_stock_datasource_endpoint (func_name, skill_section, java_file, java_method, title, followed, ported_version)
SELECT 'sw_industry_as_of', '§6.7', 'SwIndustryClient.java', 'industryAsOf',
       '申万行业归属变迁(消除前视偏差)', '1', 'v3.11.4'
WHERE NOT EXISTS (SELECT 1 FROM pw_stock_datasource_endpoint WHERE func_name = 'sw_industry_as_of');
