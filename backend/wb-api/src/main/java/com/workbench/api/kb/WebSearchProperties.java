package com.workbench.api.kb;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 联网搜索配置（Tavily）。key 走环境变量，未配置时搜索工具降级为提示文本，对话主链路不受影响。
 */
@Component
@ConfigurationProperties(prefix = "workbench.web-search")
public class WebSearchProperties {

    private Tavily tavily = new Tavily();
    /** 搜索结果注入 prompt 的最大字符数（硬上限 6000） */
    private int maxChars = 4000;
    private long connectTimeoutMs = 3000;
    private long readTimeoutMs = 15000;
    private int maxResults = 5;

    public static class Tavily {
        /** Tavily API Key（环境变量 WB_WEB_SEARCH_TAVILY_API_KEY） */
        private String apiKey = "";
        private String baseUrl = "https://api.tavily.com";

        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
    }

    public Tavily getTavily() { return tavily; }
    public void setTavily(Tavily tavily) { this.tavily = tavily; }
    public int getMaxChars() { return maxChars; }
    public void setMaxChars(int maxChars) { this.maxChars = maxChars; }
    public long getConnectTimeoutMs() { return connectTimeoutMs; }
    public void setConnectTimeoutMs(long connectTimeoutMs) { this.connectTimeoutMs = connectTimeoutMs; }
    public long getReadTimeoutMs() { return readTimeoutMs; }
    public void setReadTimeoutMs(long readTimeoutMs) { this.readTimeoutMs = readTimeoutMs; }
    public int getMaxResults() { return maxResults; }
    public void setMaxResults(int maxResults) { this.maxResults = maxResults; }

    public boolean enabled() {
        return tavily != null && tavily.getApiKey() != null && !tavily.getApiKey().isBlank();
    }
}
