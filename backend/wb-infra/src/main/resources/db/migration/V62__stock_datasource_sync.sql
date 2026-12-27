-- A股数据看板 · 上游数据源(a-stock-data)更新同步：
-- 1) 同步状态表(单行)：人工已同步基线 vs 最近巡检到的上游版本
-- 2) 端点移植台账：看板在用的上游函数 ↔ Java 文件映射(报告影响范围精确到端点级)

CREATE TABLE IF NOT EXISTS pw_stock_datasource_sync (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    base_sha VARCHAR(40) DEFAULT '',                 -- 人工已完成移植同步的基线 commit
    base_version VARCHAR(32) DEFAULT '',             -- 基线对应 SKILL 版本(如 3.11.3)
    last_seen_sha VARCHAR(40) DEFAULT '',            -- 最近巡检到的上游 commit
    last_seen_version VARCHAR(32) DEFAULT '',        -- 最近巡检到的 SKILL 版本
    last_check_time TIMESTAMPTZ,                     -- 最近一次巡检时间
    last_status VARCHAR(500) DEFAULT '',             -- 最近一次巡检结果描述
    update_time TIMESTAMPTZ
);

INSERT INTO pw_stock_datasource_sync (id, base_sha, base_version, last_seen_sha, last_seen_version, last_status, update_time)
VALUES (1, '', '', '', '', '尚未执行过巡检', now())
ON CONFLICT (id) DO NOTHING;

-- 端点移植台账（初始 = 本次扫描 Java 数据源客户端得到的移植清单；
-- 后续新移植端点手工补 INSERT，followed='0' 表示故意不移植仅记录）
CREATE TABLE IF NOT EXISTS pw_stock_datasource_endpoint (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    func_name VARCHAR(64) NOT NULL,                  -- 上游 SKILL 函数名
    skill_section VARCHAR(16) DEFAULT '',            -- 上游章节(如 §4.2，尽力标注)
    java_file VARCHAR(64) DEFAULT '',                -- 对应 Java 文件
    java_method VARCHAR(64) DEFAULT '',              -- 对应 Java 方法
    title VARCHAR(128) DEFAULT '',                   -- 中文名
    followed CHAR(1) DEFAULT '1',                    -- 1=看板在用需跟随 / 0=故意不移植仅记录
    ported_version VARCHAR(32) DEFAULT ''            -- 移植时对应的上游版本
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_stock_ds_endpoint_func ON pw_stock_datasource_endpoint (func_name);

INSERT INTO pw_stock_datasource_endpoint (func_name, skill_section, java_file, java_method, title, followed, ported_version) VALUES
    ('tencent_quotes',      '§1.1', 'TencentQuoteClient.java',  'quote',             '腾讯实时行情(批量)',           '1', '3.11.x'),
    ('full_valuation',      '§2.1', 'ValuationService.java',    'fullValuation',     '全维度估值结论',               '1', '3.11.x'),
    ('ths_eps_forecast',    '§2.2', 'ThsClient.java',           'thsEpsForecast',    '同花顺 EPS 预测',              '1', '3.11.x'),
    ('fund_flow_minute',    '§4.1', 'EastmoneyClient.java',     'fundFlowMinute',    '东财分时资金流',               '1', '3.11.x'),
    ('fund_flow_daily',     '§4.1', 'EastmoneyClient.java',     'fundFlowDaily',     '东财日级资金流',               '1', '3.11.x'),
    ('sina_fund_flow_backup','§4.1','SinaClient.java',          'fundFlowBackup',    '新浪资金流(备胎)',             '1', '3.11.x'),
    ('concept_blocks',      '§4.2', 'EastmoneyClient.java',     'conceptBlocks',     '个股所属板块/概念',            '1', '3.11.x'),
    ('stock_fund_flow_120d','§4.3', 'EastmoneyExtClient.java',  'stockFundFlow120d', '个股资金流 120 日',            '1', '3.11.x'),
    ('margin_trading',      '§4.4', 'EastmoneyExtClient.java',  'marginTrading',     '融资融券',                     '1', '3.11.x'),
    ('block_trade',         '§4.5', 'EastmoneyExtClient.java',  'blockTrade',        '大宗交易',                     '1', '3.11.x'),
    ('holder_num_change',   '§4.6', 'EastmoneyExtClient.java',  'holderNumChange',   '股东户数变化',                 '1', '3.11.x'),
    ('dividend_history',    '§4.7', 'EastmoneyExtClient.java',  'dividendHistory',   '分红历史',                     '1', '3.11.x'),
    ('lockup_expiry',       '§3.6', 'EastmoneyExtClient.java',  'lockupExpiry',      '解禁时间表',                   '1', '3.11.x'),
    ('limit_up_sentiment',  '§3.1', 'EastmoneyExtClient.java',  'limitUpSentiment',  '涨停打板情绪',                 '1', '3.11.x'),
    ('dragon_tiger',        '§7.1', 'EastmoneyExtClient.java',  'dragonTiger',       '龙虎榜个股历史',               '1', '3.11.x'),
    ('research_reports',    '§8.1', 'EastmoneyExtClient.java',  'reports',           '个股研报列表',                 '1', '3.11.x'),
    ('stock_info',          '§8.2', 'EastmoneyExtClient.java',  'stockInfo',         '东财个股信息(F10 摘要)',       '1', '3.11.x'),
    ('em_hot_rank',         '§10.1','EastmoneyExtClient.java',  'emHotRank',         '东财热榜',                     '1', '3.11.x'),
    ('em_hot_concept',      '§10.2','EastmoneyExtClient.java',  'emHotConcept',      '个股热门概念',                 '1', '3.11.x'),
    ('ths_hot_list',        '§10.3','ThsClient.java',           'thsHotList',        '同花顺热榜',                   '1', '3.11.x'),
    ('cninfo_announcements','§9.1', 'CninfoClient.java',        'announcements',     '巨潮公告',                     '1', '3.11.x'),
    ('cninfo_interaction',  '§10.4','CninfoClient.java',        'investorInteraction','巨潮互动(互动易/上证 e 互动)', '1', '3.11.x'),
    ('sina_financial_report','§5.1','SinaFinanceClient.java',   'sinaFinancialReport','新浪财务报表',                 '1', '3.11.x'),
    ('board_quotes',        '§4.8', 'EastmoneyExtClient.java',  'boardQuotes',       '板块行情快照',                 '1', '3.11.x')
ON CONFLICT (func_name) DO NOTHING;
