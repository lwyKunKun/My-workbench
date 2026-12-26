package com.workbench.api.kb;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.ai.ChatClientManager;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.AiFeatureBindingEntity;
import com.workbench.infra.ai.AiFeatureBindingJpa;
import com.workbench.infra.ai.AiModelEntity;
import com.workbench.infra.ai.AiModelJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Service;

/**
 * 运行时功能模型解析（功能 → pw_ai_feature_binding → pw_ai_model）。
 *
 * 端点策略（与场景壳一致，见 ChatClientManager 注释）：baseUrl/apiKey 一期固定走
 * 环境变量端点（openai-java 运行时构建 client 不可靠）；绑定的 model_key 通过
 * per-request options 覆盖，改绑立即生效。供应商 credential_key 仅作展示。
 */
@Service
public class AiChatModelResolver {

    private static final com.fasterxml.jackson.databind.ObjectMapper MAPPER =
            new com.fasterxml.jackson.databind.ObjectMapper();

    private final AiFeatureBindingJpa bindings;
    private final AiModelJpa models;
    private final ChatClientManager chatClientManager;

    public AiChatModelResolver(AiFeatureBindingJpa bindings, AiModelJpa models,
                               ChatClientManager chatClientManager) {
        this.bindings = bindings;
        this.models = models;
        this.chatClientManager = chatClientManager;
    }

    public Resolved resolve(AiFeature feature) {
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(feature.code)
                .orElseThrow(() -> new ServiceException(
                        "功能「" + feature.label + "」未绑定默认模型，请到后台「模型中心 → 功能模型」绑定"));
        AiModelEntity model = models.findById(binding.modelId)
                .orElseThrow(() -> new ServiceException("功能绑定的模型不存在，请重新绑定"));
        if (!"0".equals(model.status)) throw new ServiceException("绑定的模型已停用");
        return new Resolved(model.id, chatClientManager.chatClient(), model.modelKey,
                binding.disableThinking, model.displayName, supportsToolCalling(model));
    }

    /**
     * 带用户选择的解析：modelId 非空时以所选模型覆盖功能绑定默认（对齐 personal-work），
     * 所选模型必须存在且启用；模型级 credential 不支持运行时切换（同公共 key，按模型名覆盖）。
     */
    public Resolved resolve(AiFeature feature, Long modelId) {
        if (modelId == null) return resolve(feature);
        AiModelEntity model = models.findById(modelId)
                .orElseThrow(() -> new ServiceException("所选模型不存在，请重新选择"));
        if (!"0".equals(model.status)) throw new ServiceException("所选模型已停用");
        return new Resolved(model.id, chatClientManager.chatClient(), model.modelKey, null, model.displayName,
                supportsToolCalling(model));
    }

    public record Resolved(Long modelId, ChatClient client, String modelKey, String disableThinking,
                           String modelName, boolean supportsToolCalling) {}

    /** 模型 spec 的 supportsToolCalling 键（chat 模型能力标记，决定是否注入工具） */
    private static boolean supportsToolCalling(AiModelEntity model) {
        try {
            var tree = MAPPER.readTree(model.spec == null ? "{}" : model.spec);
            return tree.path("supportsToolCalling").asBoolean(false);
        } catch (Exception e) {
            return false;
        }
    }
}
