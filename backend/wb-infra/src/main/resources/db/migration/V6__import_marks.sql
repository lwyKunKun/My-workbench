-- V6：导入标记表——「是否导入过旧数据」以此为准，不依赖业务表是否为空
--（业务表里可能已有测试/运行期数据，表空判断不可靠）
CREATE TABLE import_marks (
    source      VARCHAR(32) PRIMARY KEY,   -- acts / dispatch / ideas / scorecards
    rows        INT NOT NULL DEFAULT 0,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
