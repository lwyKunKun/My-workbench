package com.workbench.ai;

import com.workbench.application.settings.LlmSettingsService;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.stereotype.Component;

/**
 * ChatClient 热管理：模型覆盖（app_settings.llm.model）变化时自动重建 ChatClient，
 * 立即生效无需重启。
 *
 * 范围说明：只有「模型名」支持界面热切换（per-request options，零风险）。
 * baseUrl/apiKey 的更换属低频操作，走 .env + 重启（openai-java SDK 的运行时
 * client 构建存在 Kotlin 校验坑，实测不可靠——见 git 历史）。
 */
@Component
public class ChatClientManager {

    private final OpenAiChatModel springModel;   // 启动时的默认模型
    private final LlmSettingsService settings;

    private volatile ChatClient current;
    private volatile String signature = "";

    public ChatClientManager(OpenAiChatModel springModel, LlmSettingsService settings) {
        this.springModel = springModel;
        this.settings = settings;
    }

    /** 取当前 ChatClient（模型覆盖变化时自动重建）。 */
    public synchronized ChatClient chatClient() {
        String modelOverride = settings.modelOverride();
        if (!modelOverride.equals(signature)) {
            var builder = ChatClient.builder(springModel);
            if (!modelOverride.isBlank()) {
                // temperature 显式 1.0：Kimi For Coding 端点只允许 1（Spring AI 默认 0.7 会被拒）；
                // DeepSeek 对 1 同样合法。不设的话 OpenAiChatOptions 类默认 0.7 会盖掉 model 层的值。
                builder.defaultOptions(OpenAiChatOptions.builder()
                        .model(modelOverride)
                        .temperature(1.0));
            }
            current = builder.build();
            signature = modelOverride;
        }
        return current;
    }
}
