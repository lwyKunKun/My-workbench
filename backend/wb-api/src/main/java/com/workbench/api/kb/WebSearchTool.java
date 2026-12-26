package com.workbench.api.kb;

import com.workbench.common.exception.ServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Map;

/**
 * Spring AI 联网搜索工具（对齐 personal-work WebSearchTool）。
 * 工具方法永不抛出未捕获异常，失败时返回降级提示给模型继续回答。
 */
@Component
public class WebSearchTool {

    private static final Logger log = LoggerFactory.getLogger(WebSearchTool.class);

    private static final int QUERY_MAX = 300;
    private static final int SNIPPET_MAX = 300;
    private static final int CONTENT_MAX = 900;
    private static final String TRUNCATE_NOTICE = "\n…（结果较长，已截断）";

    private final TavilyWebSearchProvider provider;
    private final WebSearchProperties properties;

    public WebSearchTool(TavilyWebSearchProvider provider, WebSearchProperties properties) {
        this.provider = provider;
        this.properties = properties;
    }

    @Tool(name = "web_search", description = """
            搜索互联网以获取最新或时效性信息。返回结果包含标题、链接、发布时间与摘要。
            仅在问题依赖近期事件、最新数据或外部资料时调用;回答中使用网页信息时必须注明来源链接。""")
    public String webSearch(
            @ToolParam(description = "搜索关键词或简洁问题，使用与用户问题相同的语言", required = true) String query) {
        try {
            if (!StringUtils.hasText(query)) {
                return "请提供有效的搜索关键词。";
            }
            String trimmed = query.trim();
            if (trimmed.length() > QUERY_MAX) trimmed = trimmed.substring(0, QUERY_MAX);
            List<Map<String, Object>> items = provider.search(trimmed, properties.getMaxResults());
            if (items == null || items.isEmpty()) {
                return "未找到与「" + trimmed + "」相关的网页结果。";
            }
            return formatResults(items, properties.getMaxChars());
        } catch (ServiceException e) {
            log.warn("联网搜索降级: {}", e.getMessage());
            return "联网搜索暂时不可用：" + e.getMessage() + "。请直接基于已有信息回答，或稍后重试。";
        } catch (Exception e) {
            log.warn("联网搜索调用异常: {}", e.getClass().getSimpleName());
            return "联网搜索暂时不可用，请稍后重试或直接基于已有信息回答。";
        }
    }

    /** 搜索结果格式化为紧凑文本，严格不超过 maxChars（硬上限 6000） */
    static String formatResults(List<Map<String, Object>> items, int maxChars) {
        int limit = Math.min(Math.max(maxChars, 200), 6000);
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < items.size(); i++) {
            Map<String, Object> item = items.get(i);
            StringBuilder block = new StringBuilder();
            block.append('[').append(i + 1).append(']').append(' ')
                    .append(safe(str(item.get("title")), "无标题")).append('\n');
            String url = safe(str(item.get("url")), "");
            if (StringUtils.hasText(url)) block.append("链接: ").append(url).append('\n');
            String published = safe(str(item.get("publishedDate")), "");
            if (StringUtils.hasText(published)) block.append("发布时间: ").append(published).append('\n');
            String snippet = safe(str(item.get("snippet")), "");
            if (StringUtils.hasText(snippet)) block.append("摘要: ").append(clip(snippet, SNIPPET_MAX)).append('\n');
            String content = safe(str(item.get("content")), "");
            if (StringUtils.hasText(content) && !content.equals(snippet)) {
                block.append("正文: ").append(clip(content, CONTENT_MAX)).append('\n');
            }
            block.append('\n');

            int remaining = limit - result.length();
            if (remaining <= 0) return result.toString();
            if (result.length() + block.length() <= limit) {
                result.append(block);
                continue;
            }
            if (remaining > TRUNCATE_NOTICE.length() + 40) {
                int keep = remaining - TRUNCATE_NOTICE.length();
                result.append(block, 0, Math.min(block.length(), keep));
                return trimTrailing(result) + TRUNCATE_NOTICE;
            }
            return trimTrailing(result).toString();
        }
        return trimTrailing(result).toString();
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    private static String safe(String text, String fallback) {
        return StringUtils.hasText(text) ? text.trim() : fallback;
    }

    private static String clip(String text, int max) {
        if (text == null) return "";
        return text.length() <= max ? text : text.substring(0, max) + "…";
    }

    private static String trimTrailing(StringBuilder builder) {
        int length = builder.length();
        while (length > 0 && Character.isWhitespace(builder.charAt(length - 1))) length--;
        return builder.toString();
    }
}
