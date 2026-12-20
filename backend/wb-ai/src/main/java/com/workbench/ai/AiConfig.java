package com.workbench.ai;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** ChatClient 装配 —— 底层 ChatModel 由 spring-ai-starter-model-openai 自动配置（DeepSeek 兼容端点）。 */
@Configuration
public class AiConfig {

    // ChatClient 不再作为固定 bean：由 ChatClientManager 按配置签名动态构建
    // （设置页改模型/端点/Key 立即生效）。默认 OpenAiChatModel 由 starter 自动配置。
}
