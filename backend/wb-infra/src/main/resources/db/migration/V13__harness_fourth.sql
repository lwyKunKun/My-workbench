-- V13：全部场景统一「AI 会话排第一排第四格」（阅读场景已在 V11/V12 做过）
--   ① col 清空 → 纯流式排列（显式 col 与流式混排会错乱，V11 的教训）
--   ② harness 统一 sort_order = 3（第 4 格）
--   ③ 其余 sort_order >= 3 的非 harness 面板按原相对顺序顺延为 4,5,6…

UPDATE panels SET col = NULL WHERE scene_id <> 'reading';

UPDATE panels SET sort_order = 3 WHERE type = 'harness' AND scene_id <> 'reading';

WITH ranked AS (
    SELECT p.id,
           row_number() OVER (PARTITION BY p.scene_id ORDER BY p.sort_order, p.id)
               + 3 AS rn          -- 从 4 开始顺延
    FROM panels p
    WHERE p.type <> 'harness'
      AND p.scene_id <> 'reading'
      AND p.sort_order >= 3
)
UPDATE panels p
SET sort_order = ranked.rn
FROM ranked
WHERE p.id = ranked.id;
