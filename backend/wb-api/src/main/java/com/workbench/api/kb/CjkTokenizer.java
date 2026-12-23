package com.workbench.api.kb;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * 轻量中英混合切词（检索索引用，替代 jieba 依赖）：
 * - 英文/数字串保留整词（spring、rag、gpt-4o）；
 * - 中文按 2 字滑窗 + 末尾单字（「知识库问答」→ 知识 识库 库问 问答 答），
 *   使 PG simple FTS 的整词匹配对中文有实际的召回粒度。
 * 产出为去重后的空格分隔 token 串（写入 metadata.tokens / 供 plainto_tsquery）。
 */
public final class CjkTokenizer {

    /** tokens 元数据上限：防止超长文档撑爆 metadata */
    public static final int MAX_TOKENS_CHARS = 4000;

    private CjkTokenizer() {
    }

    public static String tokenize(String text) {
        if (text == null || text.isBlank()) return "";
        Set<String> out = new LinkedHashSet<>();
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("[A-Za-z0-9][A-Za-z0-9_\\-.]*|[\\u4e00-\\u9fff]").matcher(text);
        // 先收集英文整词与单个汉字，再对连续汉字区段做二元滑窗
        java.util.List<String> units = new java.util.ArrayList<>();
        while (m.find()) {
            units.add(m.group());
        }
        StringBuilder cjkRun = new StringBuilder();
        for (String u : units) {
            boolean isCjk = u.codePoints().allMatch(cp -> cp >= 0x4e00 && cp <= 0x9fff);
            if (isCjk) {
                cjkRun.append(u);
            } else {
                flushCjk(cjkRun, out);
                out.add(u.toLowerCase());
            }
        }
        flushCjk(cjkRun, out);
        StringBuilder sb = new StringBuilder();
        for (String t : out) {
            if (sb.length() + t.length() + 1 > MAX_TOKENS_CHARS) break;
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(t);
        }
        return sb.toString();
    }

    /** 连续汉字区段：二元滑窗 + 末尾单字（单字区段直接保留） */
    private static void flushCjk(StringBuilder run, Set<String> out) {
        if (run.isEmpty()) return;
        String s = run.toString();
        if (s.length() == 1) {
            out.add(s);
        } else {
            for (int i = 0; i + 2 <= s.length(); i++) {
                out.add(s.substring(i, i + 2));
            }
            out.add(s.substring(s.length() - 1));
        }
        run.setLength(0);
    }

    /**
     * 把 tokenize 结果编成 OR tsquery（中文二元词 AND 过严；OR 召回后靠 RRF/ts_rank 排序）。
     * 例："权限 分档" → "权限 | 分档"
     */
    public static String toTsQuery(String tokens) {
        if (tokens == null || tokens.isBlank()) return "";
        StringBuilder sb = new StringBuilder();
        java.util.Set<String> stop = java.util.Set.of("的", "是", "了", "吗", "呢", "啊", "吧", "么", "什", "和", "与", "在", "有", "就", "都", "也");
        for (String t : tokens.split("\\s+")) {
            if (t.isBlank() || stop.contains(t)) continue;
            // 去掉 tsquery 特殊符号
            String clean = t.replaceAll("[^A-Za-z0-9_\u4e00-\u9fff-]", "");
            if (clean.isBlank()) continue;
            if (!sb.isEmpty()) sb.append(" | ");
            sb.append(clean);
        }
        return sb.toString();
    }
}
