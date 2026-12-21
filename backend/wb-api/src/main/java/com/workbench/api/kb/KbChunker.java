package com.workbench.api.kb;

import java.util.ArrayList;
import java.util.List;

/** 简单分块：段落优先，超长按固定窗口滑动切割（后续可换语义分块）。 */
final class KbChunker {

    private KbChunker() {}

    static List<String> chunk(String text, int chunkSize, int chunkOverlap) {
        List<String> out = new ArrayList<>();
        if (text == null || text.isBlank()) return out;
        String normalized = text.replace("\r\n", "\n").strip();
        int size = Math.max(chunkSize, 100);
        int overlap = Math.max(0, Math.min(chunkOverlap, size / 2));

        // 先按空行分段，段落能装下就直接成块
        for (String para : normalized.split("\n\n+")) {
            String p = para.strip();
            if (p.isEmpty()) continue;
            if (p.length() <= size) {
                out.add(p);
                continue;
            }
            // 超长段落滑窗
            int start = 0;
            while (start < p.length()) {
                int end = Math.min(start + size, p.length());
                out.add(p.substring(start, end).strip());
                if (end >= p.length()) break;
                start = end - overlap;
            }
        }
        return out.stream().filter(s -> !s.isBlank()).toList();
    }
}
