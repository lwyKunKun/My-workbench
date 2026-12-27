package com.workbench.api.kb;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.ai.ChatClientManager;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.AiFeatureBindingEntity;
import com.workbench.infra.ai.AiFeatureBindingJpa;
import com.workbench.infra.ai.AiModelEntity;
import com.workbench.infra.ai.AiModelJpa;
import com.workbench.infra.ai.AiProviderEntity;
import com.workbench.infra.ai.AiProviderJpa;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 运行时功能模型解析（功能 → pw_ai_feature_binding → pw_ai_model → pw_ai_provider）。
 *
 * 端点策略：按模型所属供应商的 base_url + credential_key（支持 env:变量名 引用环境变量）
 * 独立构建并缓存 ChatClient，使不同厂商（如 Kimi、DeepSeek）可同时接入、互不串端点；
 * 供应商未配置 base_url 时回退到全局默认端点（ChatClientManager，走 spring.ai.openai）。
 *
 * 思考力度（对齐 personal-work 模型层注入思路并升级为多档）：
 * 优先级：功能绑定 reasoning_effort > 旧 disable_thinking('1' 视为 none) > 模型 spec.reasoningEffort > 不发送。
 * 仅对话（chat）模型生效；Kimi 走 reasoning_effort 参数（none 档自动配 temperature=0.6，其余档温度 1.0），
 * 其他兼容模型 none 档沿用 personal-work 的 extraBody.thinking.type=disabled，其余档走标准 reasoning_effort
 * （非 Kimi 厂商多数不支持 xhigh/max，自动收敛为 high 防 400）。
 *
 * 输出 token 上限：模型 spec.maxTokens 作为兜底上限写入 optionsBuilder()，留空则不发送；
 * 业务方在 optionsBuilder() 后链式调用 .maxTokens(...)（如个股报告按章预算）可覆盖该兜底值。
 */
@Service
public class AiChatModelResolver {

    private static final com.fasterxml.jackson.databind.ObjectMapper MAPPER =
            new com.fasterxml.jackson.databind.ObjectMapper();

    /** 支持的思考力度档位（Kimi 端点实测 low/medium/high/xhigh/max 全通；none 为关闭思考） */
    public static final Set<String> SUPPORTED_EFFORTS = Set.of("none", "low", "medium", "high", "xhigh", "max");

    /** 供应商端点客户端缓存：key = baseUrl|apiKey|modelKey|effort|isKimi，复用底层 HTTP 连接池 */
    private final Map<String, ChatClient> endpointClients = new ConcurrentHashMap<>();

    private final AiFeatureBindingJpa bindings;
    private final AiModelJpa models;
    private final AiProviderJpa providers;
    private final ChatClientManager chatClientManager;

    public AiChatModelResolver(AiFeatureBindingJpa bindings, AiModelJpa models,
                               AiProviderJpa providers, ChatClientManager chatClientManager) {
        this.bindings = bindings;
        this.models = models;
        this.providers = providers;
        this.chatClientManager = chatClientManager;
    }

    public Resolved resolve(AiFeature feature) {
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(feature.code)
                .orElseThrow(() -> new ServiceException(
                        "功能「" + feature.label + "」未绑定默认模型，请到后台「模型中心 → 功能模型」绑定"));
        AiModelEntity model = models.findById(binding.modelId)
                .orElseThrow(() -> new ServiceException("功能绑定的模型不存在，请重新绑定"));
        if (!"0".equals(model.status)) throw new ServiceException("绑定的模型已停用");
        return doResolve(model, binding.reasoningEffort, binding.disableThinking);
    }

    /**
     * 带用户选择的解析：modelId 非空时以所选模型覆盖功能绑定默认（对齐 personal-work），
     * 所选模型必须存在且启用；端点与密钥按所选模型所属供应商解析，
     * 思考力度与 personal-work 一致继承该功能已保存的绑定配置。
     */
    public Resolved resolve(AiFeature feature, Long modelId) {
        if (modelId == null) return resolve(feature);
        AiModelEntity model = models.findById(modelId)
                .orElseThrow(() -> new ServiceException("所选模型不存在，请重新选择"));
        if (!"0".equals(model.status)) throw new ServiceException("所选模型已停用");
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(feature.code).orElse(null);
        return doResolve(model, binding != null ? binding.reasoningEffort : null,
                binding != null ? binding.disableThinking : null);
    }

    private Resolved doResolve(AiModelEntity model, String bindingEffort, String legacyDisableThinking) {
        boolean isChat = "chat".equals(model.modelType);
        String effort = null;
        if (isChat) {
            effort = normalizeEffort(bindingEffort);
            if (effort == null && "1".equals(legacyDisableThinking)) effort = "none";
            if (effort == null) effort = specEffort(model);
        }
        AiProviderEntity provider = providers.findByCode(model.providerCode).orElse(null);
        boolean kimi = provider != null && ("kimi".equals(provider.code)
                || (provider.baseUrl != null && provider.baseUrl.contains("kimi.com")));
        // Kimi none（关闭思考）时端点强制 temperature=0.6；其余档位 Kimi 只允许 1.0，DeepSeek 等 1.0 同样合法
        double temperature = ("none".equals(effort) && kimi) ? 0.6 : 1.0;
        Integer maxTokens = specMaxTokens(model);
        ChatClient client = resolveClient(model, provider, effort, kimi, temperature, maxTokens);
        return new Resolved(model.id, client, model.modelKey, "none".equals(effort) ? "1" : "0",
                model.displayName, supportsToolCalling(model), effort, kimi, temperature, maxTokens);
    }

    private ChatClient resolveClient(AiModelEntity model, AiProviderEntity provider, String effort,
                                     boolean kimi, double temperature, Integer maxTokens) {
        if (provider == null || !StringUtils.hasText(provider.baseUrl)) {
            // 兜底走全局默认端点时，思考参数仍由 Resolved.optionsBuilder() 按请求下发
            return chatClientManager.chatClient();
        }
        if (provider.status != null && !"0".equals(provider.status)) {
            throw new ServiceException("模型所属供应商「" + provider.displayName + "」已停用");
        }
        String baseUrl = provider.baseUrl.trim().replaceAll("/+$", "");
        String apiKey = resolveCredential(provider);
        String cacheKey = String.join("|", baseUrl, apiKey, model.modelKey,
                effort == null ? "" : effort, String.valueOf(kimi), String.valueOf(maxTokens));
        try {
            return endpointClients.computeIfAbsent(cacheKey,
                    k -> buildEndpointClient(baseUrl, apiKey, model.modelKey, effort, kimi, temperature, maxTokens));
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("供应商「" + provider.displayName + "」客户端初始化失败：" + rootMessage(e));
        }
    }

    /** 与 ImageGenService 约定一致：env:XXX 读环境变量，否则视为明文密钥（推荐一律用 env:） */
    private String resolveCredential(AiProviderEntity provider) {
        String ck = provider.credentialKey == null ? "" : provider.credentialKey.trim();
        if (ck.startsWith("env:")) {
            String envName = ck.substring(4).trim();
            String value = System.getenv(envName);
            if (!StringUtils.hasText(value)) {
                throw new ServiceException("供应商「" + provider.displayName + "」密钥环境变量 "
                        + envName + " 未配置或为空，请在 .env 配置后重启后端");
            }
            return value;
        }
        return ck;
    }

    private ChatClient buildEndpointClient(String baseUrl, String apiKey, String modelKey, String effort,
                                           boolean kimi, double temperature, Integer maxTokens) {
        OpenAiChatOptions.Builder modelOpts = OpenAiChatOptions.builder()
                .baseUrl(baseUrl)
                .model(modelKey)
                .temperature(temperature)
                // 长推理模型单次生成可能超过默认超时，给足 180s（调用方可通过 per-request options 覆盖其余参数）
                .timeout(Duration.ofSeconds(180));
        if (StringUtils.hasText(apiKey)) {
            modelOpts.apiKey(apiKey);
        }
        applyEffort(modelOpts, effort, kimi);
        OpenAiChatModel chatModel = OpenAiChatModel.builder()
                .options(modelOpts.build())
                .build();
        return ChatClient.builder(chatModel)
                .defaultOptions(defaultOptionsBuilder(modelKey, effort, kimi, temperature, maxTokens))
                .build();
    }

    private static OpenAiChatOptions.Builder defaultOptionsBuilder(String modelKey, String effort,
                                                                    boolean kimi, double temperature,
                                                                    Integer maxTokens) {
        OpenAiChatOptions.Builder b = OpenAiChatOptions.builder().model(modelKey).temperature(temperature);
        applyEffort(b, effort, kimi);
        if (maxTokens != null && maxTokens > 0) {
            b.maxTokens(maxTokens);
        }
        return b;
    }

    /** 按厂商把统一思考档位映射成具体请求参数 */
    private static void applyEffort(OpenAiChatOptions.Builder b, String effort, boolean kimi) {
        if (effort == null) return;
        if (kimi) {
            // Kimi For Coding 端点使用 reasoning_effort（none/low/medium/high/xhigh/max），不识别 thinking.type=disabled
            b.reasoningEffort(effort);
        } else if ("none".equals(effort)) {
            // 非 Kimi 沿用 personal-work 原版的 thinking.type=disabled 写法
            b.extraBody(Map.of("thinking", Map.of("type", "disabled")));
        } else {
            // 非 Kimi 兼容厂商多数只认 low/medium/high，极高/最大自动收敛为 high 防 400
            b.reasoningEffort(("xhigh".equals(effort) || "max".equals(effort)) ? "high" : effort);
        }
    }

    static String normalizeEffort(String raw) {
        if (raw == null) return null;
        String s = raw.trim().toLowerCase();
        if (s.isEmpty() || "default".equals(s)) return null;
        return SUPPORTED_EFFORTS.contains(s) ? s : null;
    }

    private static Integer specMaxTokens(AiModelEntity model) {
        try {
            var node = MAPPER.readTree(model.spec == null ? "{}" : model.spec).path("maxTokens");
            if (!node.isNumber()) return null;
            int v = node.asInt();
            return v > 0 ? v : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String specEffort(AiModelEntity model) {
        try {
            var node = MAPPER.readTree(model.spec == null ? "{}" : model.spec).path("reasoningEffort");
            return node.isTextual() ? normalizeEffort(node.asText()) : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String rootMessage(Throwable e) {
        Throwable cur = e;
        while (cur.getCause() != null && cur.getCause() != cur) cur = cur.getCause();
        return cur.getMessage() == null ? cur.toString() : cur.getMessage();
    }

    public record Resolved(Long modelId, ChatClient client, String modelKey, String disableThinking,
                           String modelName, boolean supportsToolCalling,
                           String reasoningEffort, boolean kimiEffort, double temperature, Integer maxTokens) {

        /**
         * 业务方构造 per-request options 的统一入口：自动带上模型名、与思考档位匹配的温度、思考参数和兜底 maxTokens。
         * 避免各业务代码硬编码 temperature(1.0) 导致 Kimi none 档 400；业务链式 .maxTokens(...) 可覆盖兜底上限。
         */
        public OpenAiChatOptions.Builder optionsBuilder() {
            return defaultOptionsBuilder(modelKey, reasoningEffort, kimiEffort, temperature, maxTokens);
        }
    }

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
