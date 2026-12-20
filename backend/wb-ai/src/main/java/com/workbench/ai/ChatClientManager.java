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
                builder.defaultOptions(OpenAiChatOptions.builder()
                        .model(modelOverride));   // 传 Builder（defaultOptions 签名收 Builder）
            }
            current = builder.build();
            signature = modelOverride;
        }
        return current;
    }
}
