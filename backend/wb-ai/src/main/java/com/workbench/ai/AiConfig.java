package com.workbench.ai;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** ChatClient 装配 —— 底层 ChatModel 由 spring-ai-starter-model-openai 自动配置（DeepSeek 兼容端点）。 */
@Configuration
public class AiConfig {

    @Bean
    public ChatClient chatClient(ChatClient.Builder builder) {
        return builder.build();
    }
}
