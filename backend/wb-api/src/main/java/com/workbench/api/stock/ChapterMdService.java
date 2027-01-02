package com.workbench.api.stock;

import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 全维度报告确定性 Markdown 拼装 —— 从 a-stock-data-desktop chapter_md.py 逐函数移植。
 * 数据章表格（data_md）与 AI 报告的数据底座同源；P1 纯数据展示与 P2 报告生成共用。
 */
@Service
public class ChapterMdService {

    private static final DateTimeFormatter NOW_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public String renderChapterData(String key, Map<String, Object> snapshot) {
        Map<String, Object> chapters = asMap(snapshot.get("chapters"));
        if (key.equals("ch10_summary")) {
            return ch10(snapshot, asMap(asMap(chapters.get("ch3_valuation")).get("valuation")));
        }
        Map<String, Object> data = asMap(chapters.get(key));
        return switch (key) {
            case "ch1_quote" -> ch1(data);
            case "ch2_track" -> ch2(data);
            case "ch3_valuation" -> ch3(data);
            case "ch4_finance" -> ch4(data);
            case "ch5_chips" -> ch5(data);
            case "ch6_sentiment" -> ch6(data);
            case "ch7_unlock" -> ch7(data);
            case "ch8_research" -> ch8(data);
            case "ch9_notice" -> ch9(data);
            case "appx_a_interaction" -> appxA(data);
            case "appx_b_hot" -> appxB(data);
            default -> throw new IllegalArgumentException("未知章节: " + key);
        };
    }

    private String ch1(Map<String, Object> data) {
        Map<String, Object> q = asMap(data.get("quote"));
        Object amount = q.get("amount_wan") != null ? num(q.get("amount_wan")) / 1e4 : null;
        List<String[]> rows = new ArrayList<>();
        rows.add(new String[]{"最新价", v(q.get("price")) + " 元（" + markPct(q.get("change_pct")) + "）"});
        rows.add(new String[]{"今开 / 昨收", v(q.get("open")) + " / " + v(q.get("last_close"))});
        rows.add(new String[]{"最高 / 最低", v(q.get("high")) + " / " + v(q.get("low"))});
        rows.add(new String[]{"换手率", v(q.get("turnover_pct")) + "%"});
        rows.add(new String[]{"成交额", amount != null ? v(amount) + " 亿" : "—"});
        rows.add(new String[]{"PE(TTM) / PE(静态)", v(q.get("pe_ttm")) + " / " + v(q.get("pe_static"))});
        rows.add(new String[]{"PB", v(q.get("pb"))});
        rows.add(new String[]{"总市值 / 流通市值", v(q.get("mcap_yi")) + "亿 / " + v(q.get("float_mcap_yi")) + "亿"});
        rows.add(new String[]{"量比", v(q.get("vol_ratio"))});
        rows.add(new String[]{"振幅", v(q.get("amplitude_pct")) + "%"});
        rows.add(new String[]{"涨停 / 跌停", v(q.get("limit_up")) + " / " + v(q.get("limit_down"))});

        List<String[]> boardRows = new ArrayList<>();
        for (Map<String, Object> row : asList(data.get("boards"))) {
            boardRows.add(new String[]{str(row.get("name")), str(row.get("code")),
                    markPct(row.get("change_pct")), str(row.get("lead_stock"))});
        }
        return "### 行情快照\n\n" + table(new String[]{"指标", "数值"}, rows)
                + "\n\n### 核心板块表现\n\n" + table(new String[]{"板块", "BK码", "涨跌", "领涨股"}, boardRows);
    }

    private String ch2(Map<String, Object> data) {
        Map<String, Object> p = asMap(data.get("profile"));
        List<String[]> profileRows = new ArrayList<>(List.of(
                new String[]{"股票名称", str(p.get("name"))},
                new String[]{"所属行业", str(p.get("industry"))},
                new String[]{"上市日期", str(p.get("list_date"))},
                new String[]{"总股本", money(p.get("total_shares"), "亿")},
                new String[]{"流通股本", money(p.get("float_shares"), "亿")}));
        String profile = table(new String[]{"指标", "数值"}, profileRows);

        List<String[]> boardRows = new ArrayList<>();
        for (Map<String, Object> row : asList(data.get("boards"))) {
            boardRows.add(new String[]{str(row.get("name")), str(row.get("code")),
                    markPct(row.get("change_pct")), str(row.get("lead_stock"))});
        }
        String boards = table(new String[]{"板块", "BK码", "当日涨跌", "领涨股"}, boardRows);

        Map<String, Object> evidence = asMap(data.get("evidence"));
        List<String[]> clues = new ArrayList<>();
        for (Map<String, Object> row : asList(evidence.get("reports"))) {
            clues.add(new String[]{str(row.get("date")), "研报", str(row.get("title"))});
        }
        for (Map<String, Object> row : asList(evidence.get("announcements"))) {
            clues.add(new String[]{str(row.get("date")), "公告", str(row.get("title"))});
        }
        return "### 公司与行业\n\n" + profile
                + "\n\n### 概念板块\n\n" + boards
                + "\n\n### 业务定位证据\n\n" + table(new String[]{"日期", "来源", "条目"}, clues)
                + "\n\n> 业务板块、产品、下游和壁垒仅可依据以上公开证据归纳；证据不足处标为“数据未获取”。";
    }

    private String ch3(Map<String, Object> data) {
        Map<String, Object> valuation = asMap(data.get("valuation"));
        Map<String, Object> eps = asMap(data.get("eps"));
        List<String[]> valueRows = new ArrayList<>(List.of(
                new String[]{"PE(TTM)", v(valuation.get("pe_ttm"))},
                new String[]{"PB", v(valuation.get("pb"))},
                new String[]{"前向 PE", v(valuation.get("pe_fwd"))},
                new String[]{"EPS 增速", v(valuation.get("cagr_pct")) + "%"},
                new String[]{"PEG", v(valuation.get("peg"))},
                new String[]{"PEG 评价", str(valuation.get("peg_verdict"))},
                new String[]{"PE 消化年限", v(valuation.get("digest_years")) + " 年"},
                new String[]{"机构覆盖", (valuation.get("analyst_count") != null ? str(valuation.get("analyst_count")) : "0") + " 家"}));

        List<String[]> epsRows = new ArrayList<>();
        for (Map<String, Object> row : asList(eps.get("years"))) {
            epsRows.add(new String[]{str(row.get("year")), str(row.get("analyst_count")),
                    v(row.get("eps_min")), v(row.get("eps_mean")), v(row.get("eps_max"))});
        }
        List<String[]> forecastRows = new ArrayList<>();
        for (Map<String, Object> row : asList(data.get("institution_forecasts"))) {
            forecastRows.add(new String[]{str(row.get("date")), str(row.get("org")),
                    v(row.get("eps_cur")), v(row.get("eps_next")), v(row.get("eps_next2")), str(row.get("rating"))});
        }
        Map<String, Object> quarter = asMap(data.get("latest_quarter"));
        List<String[]> quarterRows = new ArrayList<>();
        if (!quarter.isEmpty()) {
            quarterRows.add(new String[]{str(quarter.get("date")), money(quarter.get("revenue"), "亿"),
                    money(quarter.get("net_profit"), "亿"), str(quarter.get("eps"))});
        }
        return "### 估值指标\n\n" + table(new String[]{"指标", "数值"}, valueRows)
                + "\n\n### 一致预期 EPS\n\n" + table(new String[]{"年度", "机构数", "最小值", "均值", "最大值"}, epsRows)
                + "\n\n### 机构盈利预测明细\n\n" + table(new String[]{"日期", "机构", "当年E", "次年E", "后年E", "评级"}, forecastRows)
                + "\n\n### 最新季报与全年估算\n\n" + table(new String[]{"报告期", "营收", "归母净利", "EPS"}, quarterRows);
    }

    private String ch4(Map<String, Object> data) {
        List<String[]> incomeRows = new ArrayList<>();
        for (Map<String, Object> row : asList(data.get("income"))) {
            incomeRows.add(new String[]{str(row.get("date")), money(row.get("revenue"), "亿"),
                    v(row.get("revenue_yoy")) + "%", money(row.get("net_profit"), "亿"),
                    v(row.get("net_profit_yoy")) + "%", v(row.get("net_margin_pct")) + "%"});
        }
        String income = table(new String[]{"报告期", "营收", "营收同比", "归母净利", "净利同比", "净利率"}, incomeRows);

        Map<String, Object> b = asMap(data.get("balance"));
        List<String[]> balanceRows = new ArrayList<>();
        if (!b.isEmpty()) {
            balanceRows.add(new String[]{"货币资金", money(b.get("cash"), "亿")});
            balanceRows.add(new String[]{"存货", money(b.get("inventory"), "亿")});
            balanceRows.add(new String[]{"流动资产", money(b.get("current_assets"), "亿")});
            balanceRows.add(new String[]{"总资产", money(b.get("total_assets"), "亿")});
            balanceRows.add(new String[]{"短期借款", money(b.get("short_borrowings"), "亿")});
            balanceRows.add(new String[]{"流动负债", money(b.get("current_liabilities"), "亿")});
            balanceRows.add(new String[]{"负债合计", money(b.get("total_liabilities"), "亿")});
            balanceRows.add(new String[]{"归母股东权益", money(b.get("equity"), "亿")});
            balanceRows.add(new String[]{"资产负债率", v(b.get("debt_ratio_pct")) + "%"});
        }

        Map<String, Object> c = asMap(data.get("cashflow"));
        List<String[]> cashRows = new ArrayList<>();
        if (!c.isEmpty()) {
            cashRows.add(new String[]{"经营现金流净额", money(c.get("operating"), "亿")});
            cashRows.add(new String[]{"投资现金流净额", money(c.get("investing"), "亿")});
            cashRows.add(new String[]{"筹资现金流净额", money(c.get("financing"), "亿")});
            cashRows.add(new String[]{"现金净增加额", money(c.get("cash_change"), "亿")});
        }

        Map<String, Object> a = asMap(data.get("annual"));
        List<String[]> annualRows = new ArrayList<>();
        if (!a.isEmpty()) {
            annualRows.add(new String[]{str(a.get("date")), money(a.get("revenue"), "亿"),
                    money(a.get("net_profit"), "亿"), v(a.get("net_margin_pct")) + "%", str(a.get("eps"))});
        }
        return "### 利润表（近6期）\n\n" + income
                + "\n\n### 资产负债表\n\n" + table(new String[]{"指标", "数值"}, balanceRows)
                + "\n\n### 现金流量表\n\n" + table(new String[]{"指标", "数值"}, cashRows)
                + "\n\n### 上一完整财年\n\n" + table(new String[]{"报告期", "营收", "归母净利", "净利率", "EPS"}, annualRows);
    }

    private String ch5(Map<String, Object> data) {
        List<String> out = new ArrayList<>();
        Map<String, Object> windows = asMap(data.get("fund_flow_windows"));
        List<String[]> winRows = new ArrayList<>(List.of(
                new String[]{"近5日", money(windows.get("5d"), "亿")},
                new String[]{"近10日", money(windows.get("10d"), "亿")},
                new String[]{"近20日", money(windows.get("20d"), "亿")}));
        out.add("### 资金流汇总\n\n" + table(new String[]{"周期", "主力净流入"}, winRows));

        List<String[]> holders = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("holders"))) {
            holders.add(new String[]{str(r.get("date")), str(r.get("holder_num")),
                    v(r.get("change_ratio")) + "%", str(r.get("avg_shares"))});
        }
        out.add("### 股东户数\n\n" + table(new String[]{"日期", "股东户数", "环比", "户均持股"}, holders));

        List<String[]> margin = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("margin"))) {
            margin.add(new String[]{str(r.get("date")), money(r.get("rzye"), "亿"),
                    money(r.get("rzmre"), "亿"), money(r.get("rqye"), "万")});
        }
        out.add("### 融资融券（近10日）\n\n" + table(new String[]{"日期", "融资余额", "融资买入", "融券余额"}, margin));

        List<String[]> blocks = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("block_trades"))) {
            blocks.add(new String[]{str(r.get("date")), str(r.get("price")), v(r.get("premium_pct")) + "%",
                    money(r.get("amount"), "亿"), str(r.get("buyer")), str(r.get("seller"))});
        }
        out.add("### 大宗交易\n\n" + table(new String[]{"日期", "成交价", "溢价率", "成交额", "买方", "卖方"}, blocks));

        List<String[]> divs = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("dividends"))) {
            divs.add(new String[]{str(r.get("date")), str(r.get("bonus_rmb")), str(r.get("transfer_ratio")),
                    str(r.get("bonus_ratio")), str(r.get("plan"))});
        }
        out.add("### 分红\n\n" + table(new String[]{"除权日", "每股派息", "每10股转增", "每10股送股", "进度"}, divs));

        List<String[]> flows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("fund_flow_rows"))) {
            flows.add(new String[]{str(r.get("date")), money(r.get("main_net"), "亿"),
                    money(r.get("super_net"), "亿"), money(r.get("large_net"), "亿")});
        }
        out.add("### 资金流（近20日）\n\n" + table(new String[]{"日期", "主力", "超大单", "大单"}, flows));

        // v3.11.4 §3.5：dragon_tiger 为 {records, seats, institution, boards}；旧数据是 List 兼容渲染
        Object dtRaw = data.get("dragon_tiger");
        if (dtRaw instanceof Map<?, ?> dt) {
            List<String[]> lhb = new ArrayList<>();
            for (Map<String, Object> r : asList(((Map<?, ?>) dt).get("records"))) {
                lhb.add(new String[]{str(r.get("date")), str(r.get("reason")),
                        str(r.get("net_buy")), v(r.get("turnover")) + "%"});
            }
            out.add("### 龙虎榜（近60日）\n\n" + table(new String[]{"日期", "上榜原因", "净买额(万)", "换手率"}, lhb));

            Map<?, ?> inst = asMap(dt.get("institution"));
            out.add("### 最近上榜机构净额\n\n"
                    + table(new String[]{"机构买入(万)", "机构卖出(万)", "机构净额(万)"},
                            java.util.Collections.singletonList(new String[]{
                                    str(inst.get("buy_amt")), str(inst.get("sell_amt")), str(inst.get("net_amt"))})));

            Map<?, ?> seats = asMap(dt.get("seats"));
            List<String[]> seatRows = new ArrayList<>();
            for (Map<String, Object> r : asList(seats.get("buy"))) {
                seatRows.add(new String[]{"买入", str(r.get("name")), str(r.get("buy_amt")),
                        str(r.get("sell_amt")), str(r.get("net"))});
            }
            for (Map<String, Object> r : asList(seats.get("sell"))) {
                seatRows.add(new String[]{"卖出", str(r.get("name")), str(r.get("buy_amt")),
                        str(r.get("sell_amt")), str(r.get("net"))});
            }
            if (!seatRows.isEmpty()) {
                out.add("### 最近上榜席位（优先单日口径 TOP5）\n\n"
                        + table(new String[]{"方向", "席位", "买入(万)", "卖出(万)", "净额(万)"}, seatRows));
            }
            List<Map<String, Object>> boards = asList(dt.get("boards"));
            if (boards.size() > 1) {
                List<String[]> boardRows = new ArrayList<>();
                for (Map<String, Object> b : boards) {
                    Map<?, ?> bi = asMap(b.get("institution"));
                    boardRows.add(new String[]{str(b.get("reason")), str(bi.get("buy_amt")),
                            str(bi.get("sell_amt")), str(bi.get("net_amt"))});
                }
                out.add("### 上榜原因分布\n\n"
                        + table(new String[]{"上榜原因", "机构买入(万)", "机构卖出(万)", "机构净额(万)"}, boardRows));
            }
        } else {
            List<String[]> lhb = new ArrayList<>();
            for (Map<String, Object> r : asList(dtRaw)) {
                lhb.add(new String[]{str(r.get("date")), str(r.get("reason")),
                        str(r.get("net_buy_wan")), v(r.get("turnover_pct")) + "%"});
            }
            out.add("### 龙虎榜（近60日）\n\n" + table(new String[]{"日期", "上榜原因", "净买额(万)", "换手率"}, lhb));
        }

        return String.join("\n\n", out);
    }

    private String ch6(Map<String, Object> data) {
        Map<String, Object> m = asMap(data.get("market"));
        List<String[]> marketRows = new ArrayList<>(List.of(
                new String[]{"交易日", str(m.get("date"))},
                new String[]{"涨停家数", str(m.get("zt_count"))},
                new String[]{"炸板家数", str(m.get("zb_count"))},
                new String[]{"炸板率", v(m.get("break_rate")) + "%"},
                new String[]{"跌停家数", str(m.get("dt_count"))},
                new String[]{"最高连板", str(m.get("max_height"))},
                new String[]{"连板梯队", formatLadder(m.get("ladder"))}));
        List<String[]> stockRows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("board_stocks"))) {
            stockRows.add(new String[]{str(r.get("code")), str(r.get("name")), str(r.get("status")),
                    str(r.get("industry")), markPct(r.get("pct"))});
        }
        String ind = data.get("industry") != null && !str(data.get("industry")).isEmpty()
                ? str(data.get("industry")) : "所属行业";
        return "### 全市场情绪\n\n" + table(new String[]{"指标", "数值"}, marketRows)
                + "\n\n### " + ind + "涨跌停个股\n\n" + table(new String[]{"代码", "名称", "状态", "行业", "涨跌"}, stockRows);
    }

    private String ch7(Map<String, Object> data) {
        List<String[]> rows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("upcoming"))) {
            rows.add(new String[]{str(r.get("date")), str(r.get("type")), str(r.get("shares")),
                    str(r.get("able_shares")), String.format("%.2f%%", num(r.get("ratio")) * 100)});
        }
        return table(new String[]{"解禁日期", "类型", "解禁股数(万股)", "实际可流通", "占总股本"}, rows);
    }

    private String ch8(Map<String, Object> data) {
        Object total = data.get("total") != null ? data.get("total") : 0;
        String intro = "研报总数：**" + total + "**；评级分布：**" + ratingDistribution(data.get("rating_distribution")) + "**。";
        List<String[]> rows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("items")).stream().limit(10).toList()) {
            rows.add(new String[]{str(r.get("date")), str(r.get("org")), str(r.get("title")), str(r.get("rating"))});
        }
        return intro + "\n\n" + table(new String[]{"日期", "机构", "标题", "评级"}, rows);
    }

    private String ch9(Map<String, Object> data) {
        List<String[]> rows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("items"))) {
            rows.add(new String[]{str(r.get("date")), str(r.get("type")), str(r.get("title"))});
        }
        return table(new String[]{"日期", "类型", "标题"}, rows);
    }

    private String appxA(Map<String, Object> data) {
        String intro = "来源：" + (data.get("source") != null ? str(data.get("source")) : "—")
                + "；回复率：" + v(data.get("answered_ratio")) + "%。";
        List<String[]> rows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("items"))) {
            Object askTime = r.get("ask_time") != null ? r.get("ask_time") : r.get("question_time");
            String q = str(r.get("question"));
            String a = str(r.get("answer"));
            rows.add(new String[]{str(askTime), q.substring(0, Math.min(100, q.length())),
                    r.get("answer") != null && !str(r.get("answer")).isEmpty() ? "已回复" : "未回复",
                    a.substring(0, Math.min(120, a.length()))});
        }
        return intro + "\n\n" + table(new String[]{"日期", "提问摘要", "状态", "回复摘要"}, rows);
    }

    private String appxB(Map<String, Object> data) {
        Map<String, Object> item = asMap(data.get("ths_item"));
        Map<String, Object> em = asMap(data.get("em_item"));
        List<String> concepts = new ArrayList<>();
        for (Object c : listOf(item.get("concepts"))) {
            if (c != null) {
                concepts.add(String.valueOf(c));
            }
        }
        List<String[]> summaryRows = new ArrayList<>(List.of(
                new String[]{"同花顺热榜排名", str(item.get("rank"))},
                new String[]{"热度值", str(item.get("heat"))},
                new String[]{"排名变化", str(item.get("rank_chg"))},
                new String[]{"东财人气排名", str(em.get("rank"))},
                new String[]{"东财排名变化", str(em.get("rank_chg"))},
                new String[]{"概念标签", String.join("、", concepts)}));
        List<String[]> conceptRows = new ArrayList<>();
        for (Map<String, Object> r : asList(data.get("concepts"))) {
            conceptRows.add(new String[]{str(r.get("concept")), str(r.get("bk")), str(r.get("hit"))});
        }
        return "### 个股热度\n\n" + table(new String[]{"指标", "数值"}, summaryRows)
                + "\n\n### 热门概念命中\n\n" + table(new String[]{"热门概念", "BK码", "命中热度"}, conceptRows);
    }

    private String ch10(Map<String, Object> snapshot, Map<String, Object> valuation) {
        Double price = numOrNull(valuation.get("price"));
        Double eps = numOrNull(valuation.get("eps_cur"));
        Double growth = numOrNull(valuation.get("cagr_pct"));
        List<String[]> rows = new ArrayList<>();
        for (String[] pair : new String[][]{{"保守", "0.9"}, {"一致预期", "1.0"}, {"乐观", "1.1"}}) {
            double factor = Double.parseDouble(pair[1]);
            Double scenarioEps = eps != null ? eps * factor : null;
            Double pe = (price != null && scenarioEps != null && scenarioEps != 0) ? price / scenarioEps : null;
            Double scenarioGrowth = growth != null ? growth * factor : null;
            Double peg = (pe != null && scenarioGrowth != null && scenarioGrowth > 0) ? pe / scenarioGrowth : null;
            rows.add(new String[]{pair[0], v(scenarioEps), v(pe), v(scenarioGrowth) + "%", v(peg)});
        }
        return "### PEG / 估值情景校验\n\n" + table(new String[]{"情景", "EPS口径", "前向PE", "增速", "PEG"}, rows);
    }

    /** 关键事实摘要（喂给综合评估 prompt，P2 使用）。 */
    public String extractKeyFacts(Map<String, Object> snapshot, Map<String, String> chapterComments) {
        Map<String, Object> chapters = asMap(snapshot.get("chapters"));
        Map<String, Object> q = asMap(asMap(chapters.get("ch1_quote")).get("quote"));
        Map<String, Object> valuation = asMap(asMap(chapters.get("ch3_valuation")).get("valuation"));
        Map<String, Object> finance = asMap(chapters.get("ch4_finance"));
        Map<String, Object> latestQuarter = asMap(finance.get("latest_quarter"));
        Map<String, Object> sentiment = asMap(asMap(chapters.get("ch6_sentiment")).get("market"));
        List<Map<String, Object>> unlock = asList(asMap(chapters.get("ch7_unlock")).get("upcoming"));
        List<String> lines = new ArrayList<>();
        lines.add("股票：" + snapshot.get("name") + "（" + snapshot.get("code") + "）");
        lines.add("现价/涨跌：" + str(q.get("price")) + " / " + str(q.get("change_pct")) + "%");
        lines.add("估值：PE(TTM)=" + str(valuation.get("pe_ttm")) + "，前向PE=" + str(valuation.get("pe_fwd"))
                + "，PEG=" + str(valuation.get("peg")) + "，PB=" + str(valuation.get("pb")));
        lines.add("盈利：" + str(latestQuarter.get("date")) + " 归母净利=" + money(latestQuarter.get("net_profit"), "亿"));
        lines.add("情绪：涨停" + str(sentiment.get("zt_count")) + "，炸板率" + str(sentiment.get("break_rate"))
                + "%，最高连板" + str(sentiment.get("max_height")));
        lines.add("未来180天解禁批次：" + unlock.size());
        for (Map.Entry<String, String> en : chapterComments.entrySet()) {
            if (!en.getKey().equals("ch10_summary") && en.getValue() != null && !en.getValue().isEmpty()) {
                String c = en.getValue();
                lines.add(en.getKey() + "点评：" + c.substring(0, Math.min(220, c.length())));
            }
        }
        return String.join("\n", lines);
    }

    /** 拼装完整 Markdown 报告（数据表 + AI 点评），P2 报告落盘/导出用。 */
    public String assembleReport(Map<String, Object> snapshot, Map<String, Map<String, Object>> chapterResults,
                                 Map<String, String> meta) {
        String generated = meta.get("generated_at") != null
                ? meta.get("generated_at") : LocalDateTime.now().format(NOW_FMT);
        List<String> lines = new ArrayList<>();
        lines.add("# " + snapshot.get("name") + "-" + snapshot.get("code") + " 全维度分析");
        lines.add("");
        lines.add("> 生成时间：" + generated + " | 数据来源：A股全栈数据工具包与公开市场数据");
        lines.add("");
        lines.add("---");
        for (Chapters.Def chapter : Chapters.ALL) {
            Map<String, Object> result = chapterResults.getOrDefault(chapter.key(), Map.of());
            lines.add("");
            lines.add("## " + chapter.title());
            lines.add("");
            Object dataMd = result.get("data_md");
            lines.add(dataMd != null && !str(dataMd).isEmpty() ? str(dataMd) : "> 数据未获取。");
            Object commentMd = result.get("comment_md");
            if (commentMd != null && !str(commentMd).isEmpty()) {
                lines.add("");
                lines.add(str(commentMd));
            }
        }
        lines.add("");
        lines.add("---");
        lines.add("");
        lines.add("> 本报告由公开数据与 AI 辅助生成 | " + generated.substring(0, Math.min(10, generated.length())) + " | 不构成投资建议");
        return String.join("\n", lines).trim() + "\n";
    }

    // ---------- 基础格式化 ----------

    private static String v(Object value) {
        if (value == null || "".equals(value) || "--".equals(value)) {
            return "—";
        }
        if (value instanceof Double d) {
            return String.format("%.2f", d);
        }
        return String.valueOf(value);
    }

    private static String money(Object value, String unit) {
        if (value == null || "".equals(value)) {
            return "—";
        }
        try {
            double d = num(value);
            double divisor = unit.equals("亿") ? 1e8 : 1e4;
            return String.format("%.2f%s", d / divisor, unit);
        } catch (Exception e) {
            return "—";
        }
    }

    private static String str(Object value) {
        return value == null ? "—" : v(value);
    }

    private static String esc(String value) {
        return (value == null || value.equals("null") ? "—" : value).replace("|", "｜").replace("\n", " ");
    }

    private static String table(String[] headers, List<String[]> rows) {
        if (rows == null || rows.isEmpty()) {
            return "> 数据未获取或当前无相关记录。";
        }
        StringBuilder sb = new StringBuilder("| ").append(String.join(" | ", headers)).append(" |\n|");
        for (int i = 0; i < headers.length; i++) {
            sb.append("---|");
        }
        for (String[] row : rows) {
            sb.append("\n| ");
            List<String> cells = new ArrayList<>();
            for (String item : row) {
                cells.add(esc(item));
            }
            sb.append(String.join(" | ", cells)).append(" |");
        }
        return sb.toString();
    }

    private static String markPct(Object value) {
        if (value == null || "".equals(value)) {
            return "—";
        }
        try {
            double number = Double.parseDouble(String.valueOf(value));
            String marker = number > 0 ? "🔴" : number < 0 ? "🟢" : "";
            return marker + String.format("%.2f%%", number);
        } catch (Exception e) {
            return v(value);
        }
    }

    private static String ratingDistribution(Object raw) {
        if (raw instanceof Map<?, ?> m && !m.isEmpty()) {
            return m.entrySet().stream()
                    .map(e -> e.getKey() + "=" + e.getValue())
                    .collect(Collectors.joining("、"));
        }
        return "—";
    }

    private static String formatLadder(Object ladder) {
        if (ladder instanceof Map<?, ?> m && !m.isEmpty()) {
            return m.entrySet().stream()
                    .map(e -> e.getKey() + "板×" + e.getValue())
                    .collect(Collectors.joining("、"));
        }
        return "—";
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map<?, ?> m ? (Map<String, Object>) m : new LinkedHashMap<>();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asList(Object v) {
        if (v instanceof List<?> list) {
            List<Map<String, Object>> out = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof Map<?, ?> m) {
                    out.add((Map<String, Object>) m);
                }
            }
            return out;
        }
        return List.of();
    }

    private static List<Object> listOf(Object v) {
        return v instanceof List<?> l ? new ArrayList<>(l) : List.of();
    }

    private static double num(Object v) {
        Double d = numOrNull(v);
        return d == null ? 0.0 : d;
    }

    private static Double numOrNull(Object v) {
        if (v == null) {
            return null;
        }
        if (v instanceof Number n) {
            return n.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(v));
        } catch (Exception e) {
            return null;
        }
    }
}
