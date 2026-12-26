package com.workbench.api.kb;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.common.exception.ServiceException;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Tavily 联网搜索实现（Spring RestClient，不引入搜索 SDK）。
 * key/baseUrl 每次 search() 动态读取；未配置 key 抛 ServiceException 由工具层降级。
 */
@Component
public class TavilyWebSearchProvider {

    private static final int SNIPPET_MAX = 400;
    private static final int CONTENT_MAX = 2000;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final WebSearchProperties properties;
    private final RestClient restClient;

    public TavilyWebSearchProvider(WebSearchProperties properties) {
        this.properties = properties;
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /** 搜索并返回条目列表（title/url/publishedDate/snippet/content） */
    public List<Map<String, Object>> search(String query, int maxResults) {
        WebSearchProperties.Tavily tavily = properties.getTavily();
        String apiKey = tavily == null || tavily.getApiKey() == null ? "" : tavily.getApiKey().trim();
        if (!StringUtils.hasText(apiKey)) {
            throw new ServiceException("尚未配置联网搜索服务 API Key");
        }
        String baseUrl = (tavily.getBaseUrl() == null ? "" : tavily.getBaseUrl().trim());
        if (!StringUtils.hasText(baseUrl)) baseUrl = "https://api.tavily.com";
        String url = baseUrl.endsWith("/") ? baseUrl + "search" : baseUrl + "/search";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("api_key", apiKey);
        body.put("query", query);
        body.put("search_depth", "basic");
        body.put("max_results", Math.max(1, Math.min(maxResults, 10)));
        body.put("include_answer", false);

        String resp;
        try {
            resp = restClient.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (Exception e) {
            throw new ServiceException("联网搜索请求失败：" + rootMessage(e));
        }
        return parseResults(resp);
    }

    private List<Map<String, Object>> parseResults(String resp) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (!StringUtils.hasText(resp)) return out;
        try {
            JsonNode root = MAPPER.readTree(resp);
            JsonNode results = root.get("results");
            if (results == null || !results.isArray()) return out;
            for (JsonNode node : results) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("title", textOf(node.get("title"), "无标题"));
                item.put("url", textOf(node.get("url"), ""));
                item.put("publishedDate", textOf(node.get("published_date"), ""));
                String snippet = textOf(node.get("content"), "");
                if (snippet.length() > SNIPPET_MAX) snippet = snippet.substring(0, SNIPPET_MAX) + "…";
                item.put("snippet", snippet);
                String content = snippet;
                item.put("content", content.length() > CONTENT_MAX ? content.substring(0, CONTENT_MAX) + "…" : content);
                out.add(item);
            }
        } catch (Exception ignored) {
            // 解析失败按空结果处理，由工具层给出降级文案
        }
        return out;
    }

    private static String textOf(JsonNode node, String fallback) {
        return node == null || node.isNull() || !StringUtils.hasText(node.asText()) ? fallback : node.asText();
    }

    private static String rootMessage(Throwable t) {
        Throwable cur = t;
        while (cur.getCause() != null && cur.getCause() != cur) cur = cur.getCause();
        return cur.getMessage() == null ? cur.getClass().getSimpleName() : cur.getMessage();
    }
}
