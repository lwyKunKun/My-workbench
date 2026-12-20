package com.workbench.application.settings;

import com.workbench.domain.settings.AppSettingRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * LLM 配置（运行时可改，存 app_settings 覆盖环境变量默认值）。
 *
 * 优先级：app_settings 覆盖 > 环境变量/启动默认。
 * 改配置后立即生效（ChatClientManager 检测配置签名变化自动重建 ChatClient），无需重启。
 *
 * key 约定：llm.model / llm.base-url / llm.api-key
 */
@Service
public class LlmSettingsService {

    public static final String KEY_MODEL = "llm.model";
    public static final String KEY_BASE_URL = "llm.base-url";
    public static final String KEY_API_KEY = "llm.api-key";

    private final AppSettingRepository settings;

    @Value("${spring.ai.openai.chat.options.model}")
    private String defModel;

    @Value("${spring.ai.openai.base-url}")
    private String defBaseUrl;

    @Value("${spring.ai.openai.api-key:}")
    private String defApiKey;

    public LlmSettingsService(AppSettingRepository settings) {
        this.settings = settings;
    }

    /** 当前生效模型（覆盖 > 默认）。 */
    public String effectiveModel() {
        return settings.get(KEY_MODEL).orElse(defModel);
    }

    /** 模型覆盖值（空串 = 无覆盖，走默认）。ChatClientManager 热重建用。 */
    public String modelOverride() {
        return settings.get(KEY_MODEL).orElse("");
    }

    /** 是否有模型覆盖。 */
    public boolean overridden() {
        return settings.get(KEY_MODEL).isPresent();
    }

    /** 设置页展示。 */
    public Map<String, Object> display() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("model", effectiveModel());
        m.put("baseUrl", defBaseUrl);
        m.put("apiKey", defApiKey.isBlank() ? "（未配置）"
                : defApiKey.substring(0, Math.min(defApiKey.length(), 8)) + "…");
        m.put("overridden", overridden());
        return m;
    }

    /** 更新模型覆盖。null = 不改；空串 = 清除覆盖（回落默认）。 */
    public void updateModel(String model) {
        if (model == null) return;
        if (model.isBlank()) settings.remove(KEY_MODEL);
        else settings.put(KEY_MODEL, model);
    }
}
