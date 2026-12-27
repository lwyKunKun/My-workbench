package com.workbench.api.stock;

import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 股票代码归一化与市场前缀路由 —— 从 a-stock-data-desktop ticker.py 1:1 移植。
 * 所有数据源调用的前置基础：任意受支持写法 → 纯 6 位数字；市场前缀 sh/sz/bj 路由。
 */
public final class TickerUtil {

    private TickerUtil() {}

    /** 沪市指数白名单：与深市 000xxx 个股同段，需白名单区分 */
    private static final Set<String> SH_INDEX =
            Set.of("000300", "000905", "000016", "000688", "000852", "000010");

    /** 整串锚定匹配，只认受支持写法；市场标识前缀、后缀二选一，不能同时出现。 */
    private static final Pattern TICKER_RE =
            Pattern.compile("^(?:(sh|sz|bj)(\\d{6})|(\\d{6})(?:\\.(sh|sz|bj))?)$", Pattern.CASE_INSENSITIVE);

    private static String naturalMarket(String digits) {
        if (digits.startsWith("4") || digits.startsWith("8") || digits.startsWith("92")) {
            return "bj";
        }
        char c0 = digits.charAt(0);
        if (c0 == '5' || c0 == '6' || c0 == '9') {
            return "sh";
        }
        return "sz";
    }

    /** 6位代码 → 市场前缀（sh/sz/bj）。支持显式前缀/后缀透传以解决歧义。 */
    public static String getPrefix(String code) {
        String c = code.toLowerCase().trim();
        if (c.endsWith(".sh") || c.endsWith(".sz") || c.endsWith(".bj")) {
            return c.substring(c.length() - 2);
        }
        if (c.startsWith("sh") || c.startsWith("sz") || c.startsWith("bj")) {
            return c.substring(0, 2);
        }
        if (c.startsWith("92")) {
            return "bj";
        }
        if (c.startsWith("5") || c.startsWith("6") || c.startsWith("9")) {
            return "sh";
        }
        if (c.startsWith("4") || c.startsWith("8")) {
            return "bj";
        }
        if (SH_INDEX.contains(c)) {
            return "sh";
        }
        return "sz";
    }

    /**
     * 任意受支持写法 → 纯 6 位数字代码（600519 / SH600519 / 600519.SH 等）。
     * stockOnly=true：个股专用接口传这个，会拒绝显式指数写法。
     * 不匹配时抛 IllegalArgumentException，绝不静默返回空串或猜一个代码。
     */
    public static String normTicker(String code, boolean stockOnly) {
        String raw = String.valueOf(code).trim();
        Matcher m = TICKER_RE.matcher(raw);
        if (!m.matches()) {
            throw new IllegalArgumentException(
                    "无法把 '" + code + "' 解析为 6 位股票代码；"
                            + "支持格式：600519 / SH600519 / sh600519 / 600519.SH"
                            + "（前缀与后缀二选一，不能同时写）");
        }
        String digits = m.group(2) != null ? m.group(2) : m.group(3);
        String market = (m.group(1) != null ? m.group(1) : m.group(4));
        market = market == null ? "" : market.toLowerCase();
        if (!market.isEmpty()) {
            if (digits.startsWith("000")) {
                // 000xxx 是沪市指数/深市个股共用的歧义段，显式标识在此是「消歧」不是「矛盾」
                if (market.equals("bj")) {
                    throw new IllegalArgumentException(
                            "'" + code + "' 市场标识与号段矛盾：000xxx 不属北交所。");
                }
                if (stockOnly && market.equals("sh")) {
                    throw new IllegalArgumentException(
                            "'" + code + "' 指向沪市指数而非个股（沪市无 000xxx 个股），本接口只服务个股。"
                                    + "要查同号段的深市个股请显式传 sz" + digits + "。");
                }
            } else {
                String nat = naturalMarket(digits);
                if (!market.equals(nat)) {
                    throw new IllegalArgumentException(
                            "'" + code + "' 的市场标识与号段矛盾：" + digits + " 属 " + nat
                                    + " 市，而不是 " + market + " 市。（改用 " + nat + digits + " 或去掉市场标识）");
                }
            }
        }
        return digits;
    }

    public static String normTicker(String code) {
        return normTicker(code, false);
    }

    /** 东财 secid 的市场号：沪=1，深/北=0。 */
    public static int emMarketCode(String code) {
        return getPrefix(code).equals("sh") ? 1 : 0;
    }

    /** 东财 push2/push2his 的 secid，如 1.600519 / 0.300750。 */
    public static String emSecid(String code) {
        return emMarketCode(code) + "." + normTicker(code);
    }
}
