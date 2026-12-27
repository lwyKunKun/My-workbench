package com.workbench.api.stock;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 全维度报告章节定义 —— 与 a-stock-data-desktop chapters.py 完全一致。
 * 10 个正章（ch10_summary 为综合评估）+ 2 个附加附录。
 */
public final class Chapters {

    private Chapters() {}

    public record Def(String key, String title) {}

    public static final List<Def> ALL = List.of(
            new Def("ch1_quote", "一、实时行情"),
            new Def("ch2_track", "二、赛道定位"),
            new Def("ch3_valuation", "三、估值分析"),
            new Def("ch4_finance", "四、财务数据"),
            new Def("ch5_chips", "五、筹码面"),
            new Def("ch6_sentiment", "六、打板情绪"),
            new Def("ch7_unlock", "七、解禁预警"),
            new Def("ch8_research", "八、研报摘要"),
            new Def("ch9_notice", "九、重要公告"),
            new Def("ch10_summary", "十、综合评估"),
            new Def("appx_a_interaction", "附加A、投资者互动"),
            new Def("appx_b_hot", "附加B、热度")
    );

    /** 需要 AI 点评的章节（除综合评估外的全部章） */
    public static List<Def> commentChapters() {
        return ALL.stream().filter(c -> !c.key().equals("ch10_summary")).toList();
    }

    public static Map<String, Object> initialChapterState(Def c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", c.key());
        m.put("title", c.title());
        m.put("state", "pending");
        return m;
    }

    public static List<Map<String, Object>> initialChapterStates() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (Def c : ALL) {
            list.add(initialChapterState(c));
        }
        return list;
    }
}
