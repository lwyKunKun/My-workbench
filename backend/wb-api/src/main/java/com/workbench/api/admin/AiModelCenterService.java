package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.ai.AiCatalog.AiModelType;
import com.workbench.common.constant.Constants;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import com.fasterxml.jackson.databind.ObjectMapper;

/** AI 模型中心：供应商 / 模型库 / 功能绑定 / Skills（移植 personal-work 模型中心）。 */
@Service
public class AiModelCenterService {
    private final AiProviderJpa providers;
    private final AiModelJpa models;
    private final AiFeatureBindingJpa bindings;
    private final AiSkillJpa skills;
    private final com.workbench.api.kb.KbSkillRegistry skillRegistry;

    public AiModelCenterService(AiProviderJpa providers, AiModelJpa models,
                                AiFeatureBindingJpa bindings, AiSkillJpa skills,
                                com.workbench.api.kb.KbSkillRegistry skillRegistry) {
        this.providers = providers;
        this.models = models;
        this.bindings = bindings;
        this.skills = skills;
        this.skillRegistry = skillRegistry;
    }

    // ---------- 供应商 ----------

    public List<AiProviderEntity> listProviders(String status) {
        return providers.findAllByOrderBySortOrderAscIdAsc().stream()
                .filter(p -> !StringUtils.hasText(status) || status.equals(p.status))
                .toList();
    }

    @Transactional
    public void addProvider(AiProviderEntity p) {
        if (!StringUtils.hasText(p.code) || !p.code.matches("[a-z0-9-]{2,32}")) {
            throw new ServiceException("供应商标识须为 2-32 位小写字母/数字/中划线");
        }
        if (!StringUtils.hasText(p.displayName)) throw new ServiceException("显示名必填");
        if (!StringUtils.hasText(p.protocol)) throw new ServiceException("协议必填");
        if (providers.existsByCode(p.code)) throw new ServiceException("供应商标识已存在");
        if (p.sortOrder == null) p.sortOrder = 0;
        if (!StringUtils.hasText(p.status)) p.status = Constants.NORMAL;
        p.createTime = Instant.now();
        try { p.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        providers.save(p);
    }

    @Transactional
    public void updateProvider(AiProviderEntity p) {
        if (p.id == null) throw new ServiceException("id 必填");
        AiProviderEntity db = providers.findById(p.id).orElseThrow(() -> new ServiceException("供应商不存在"));
        if (StringUtils.hasText(p.displayName)) db.displayName = p.displayName.trim();
        if (StringUtils.hasText(p.protocol)) db.protocol = p.protocol;
        db.baseUrl = p.baseUrl == null ? "" : p.baseUrl.trim();
        db.credentialKey = p.credentialKey == null ? "" : p.credentialKey.trim();
        if (StringUtils.hasText(p.status)) db.status = p.status;
        if (p.sortOrder != null) db.sortOrder = p.sortOrder;
        db.remark = p.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        providers.save(db);
    }

    @Transactional
    public void deleteProvider(Long id) {
        AiProviderEntity db = providers.findById(id).orElseThrow(() -> new ServiceException("供应商不存在"));
        long used = models.countByProviderCode(db.code);
        if (used > 0) throw new ServiceException("供应商名下存在 " + used + " 个模型，不允许删除");
        providers.deleteById(id);
    }

    private static final ObjectMapper JSON = new ObjectMapper();

    private static final List<Map<String, String>> PROTOCOL_META = List.of(
            Map.of("code", "openai-chat", "label", "OpenAI 兼容对话", "modelType", "chat"),
            Map.of("code", "openai-image", "label", "OpenAI 绘画 (images/generations)", "modelType", "image"),
            Map.of("code", "zhipu", "label", "智谱 AI", "modelType", "chat"),
            Map.of("code", "volc", "label", "火山方舟", "modelType", "chat"),
            Map.of("code", "minimax", "label", "MiniMax", "modelType", "chat"),
            Map.of("code", "openrouter", "label", "OpenRouter", "modelType", "chat"));

    public List<Map<String, Object>> providerVos(String status) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AiProviderEntity p : listProviders(status)) out.add(providerVo(p));
        return out;
    }

    public Map<String, Object> providerVoById(Long id) {
        return providerVo(providers.findById(id).orElseThrow(() -> new ServiceException("供应商不存在")));
    }

    private Map<String, Object> providerVo(AiProviderEntity p) {
        Map<String, Object> m = providerBaseVo(p);
        String label = p.protocol;
        String pType = "openai-image".equals(p.protocol) ? "image" : "chat";
        for (Map<String, String> pr : PROTOCOL_META) {
            if (Objects.equals(pr.get("code"), p.protocol)) {
                label = pr.get("label");
                pType = pr.get("modelType");
            }
        }
        m.put("protocolLabel", label);
        m.put("modelType", pType);
        m.put("configured", isProviderConfigured(p));
        m.put("modelCount", models.countByProviderCode(p.code));
        return m;
    }

    private Map<String, Object> providerBaseVo(AiProviderEntity p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.id);
        m.put("code", p.code);
        m.put("displayName", p.displayName);
        m.put("protocol", p.protocol);
        m.put("baseUrl", p.baseUrl);
        m.put("credentialKey", p.credentialKey);
        m.put("status", p.status);
        m.put("sortOrder", p.sortOrder);
        m.put("remark", p.remark);
        m.put("createBy", p.createBy);
        m.put("createTime", p.createTime == null ? null : p.createTime.toString());
        m.put("updateBy", p.updateBy);
        m.put("updateTime", p.updateTime == null ? null : p.updateTime.toString());
        return m;
    }

    private boolean isProviderConfigured(AiProviderEntity p) {
        if (p.baseUrl != null && !p.baseUrl.isBlank()) return true;
        String ck = p.credentialKey;
        if (ck == null || ck.isBlank()) return false;
        if (ck.startsWith("env:")) {
            String v = System.getenv(ck.substring(4));
            return v != null && !v.isBlank();
        }
        return true;
    }

    public void changeProviderStatus(Long id, String status) {
        if (!Constants.NORMAL.equals(status) && !Constants.DISABLE.equals(status)) {
            throw new ServiceException("状态只能是 0 或 1");
        }
        AiProviderEntity p = providers.findById(id).orElseThrow(() -> new ServiceException("供应商不存在"));
        p.status = status;
        p.updateTime = Instant.now();
        providers.save(p);
    }

    public AiModelEntity toModelEntity(Map<String, Object> body) {
        AiModelEntity m = new AiModelEntity();
        Object id = body.get("id");
        if (id != null && !String.valueOf(id).isBlank()) m.id = Long.valueOf(String.valueOf(id));
        if (body.get("modelType") != null) m.modelType = String.valueOf(body.get("modelType"));
        if (body.get("providerCode") != null) m.providerCode = String.valueOf(body.get("providerCode"));
        if (body.get("modelKey") != null) m.modelKey = String.valueOf(body.get("modelKey"));
        if (body.get("displayName") != null) m.displayName = String.valueOf(body.get("displayName"));
        if (body.get("status") != null) m.status = String.valueOf(body.get("status"));
        if (body.get("sortOrder") != null) m.sortOrder = Integer.valueOf(String.valueOf(body.get("sortOrder")));
        m.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        Map<String, Object> specMap = new LinkedHashMap<>();
        Object spec = body.get("spec");
        if (spec instanceof Map<?, ?> sm) {
            for (Map.Entry<?, ?> e : sm.entrySet()) specMap.put(String.valueOf(e.getKey()), e.getValue());
        } else if (spec instanceof String s && !s.isBlank()) {
            try {
                Map<?, ?> sm = JSON.readValue(s, Map.class);
                for (Map.Entry<?, ?> e : sm.entrySet()) specMap.put(String.valueOf(e.getKey()), e.getValue());
            } catch (Exception ignored) {}
        }
        if (body.containsKey("supportsToolCalling") && body.get("supportsToolCalling") != null) {
            specMap.put("supportsToolCalling", Boolean.TRUE.equals(body.get("supportsToolCalling"))
                    || "true".equals(String.valueOf(body.get("supportsToolCalling"))));
        }
        try { m.spec = JSON.writeValueAsString(specMap); } catch (Exception e) { m.spec = "{}"; }
        return m;
    }

    public Map<String, Object> modelVo(AiModelEntity m) {
        Map<String, Object> v = modelBaseVo(m);
        Map<String, Object> spec = specMapOf(m);
        v.put("spec", spec);
        v.put("supportsToolCalling", Boolean.TRUE.equals(spec.get("supportsToolCalling")));
        AiProviderEntity p = providers.findByCode(m.providerCode).orElse(null);
        v.put("providerName", p != null ? p.displayName : m.providerCode);
        v.put("providerConfigured", p != null && isProviderConfigured(p));
        v.put("available", Constants.NORMAL.equals(m.status));
        return v;
    }

    private Map<String, Object> modelBaseVo(AiModelEntity m) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("id", m.id);
        v.put("modelType", m.modelType);
        v.put("providerCode", m.providerCode);
        v.put("modelKey", m.modelKey);
        v.put("displayName", m.displayName);
        v.put("status", m.status);
        v.put("sortOrder", m.sortOrder);
        v.put("remark", m.remark);
        v.put("createBy", m.createBy);
        v.put("createTime", m.createTime == null ? null : m.createTime.toString());
        v.put("updateBy", m.updateBy);
        v.put("updateTime", m.updateTime == null ? null : m.updateTime.toString());
        return v;
    }

    private Map<String, Object> specMapOf(AiModelEntity m) {
        if (m.spec == null || m.spec.isBlank()) return new LinkedHashMap<>();
        try { return JSON.readValue(m.spec, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {}); }
        catch (Exception e) { return new LinkedHashMap<>(); }
    }

    public TableDataInfo<Map<String, Object>> pageModelVos(String modelType, String providerCode, String status,
                                                          String keyword, int pageNum, int pageSize) {
        Page<AiModelEntity> page = pageModelsEntity(modelType, providerCode, status, pageNum, pageSize);
        List<Map<String, Object>> vos = new ArrayList<>(page.getContent().stream().map(this::modelVo).toList());
        if (StringUtils.hasText(keyword)) {
            String kw = keyword.trim().toLowerCase();
            vos = vos.stream().filter(v -> String.valueOf(v.get("modelKey")).toLowerCase().contains(kw)
                    || String.valueOf(v.get("displayName")).toLowerCase().contains(kw)).toList();
        }
        return TableDataInfo.of(vos, page.getTotalElements());
    }

    private Page<AiModelEntity> pageModelsEntity(String modelType, String providerCode, String status, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        return models.search(n(modelType), n(providerCode), n(status), PageRequest.of(pn - 1, ps));
    }

    public Map<String, Object> modelOptionVo(AiModelEntity m) {
        AiProviderEntity p = providers.findByCode(m.providerCode).orElse(null);
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("id", m.id);
        o.put("displayName", m.displayName);
        o.put("modelKey", m.modelKey);
        o.put("providerCode", m.providerCode);
        o.put("providerName", p != null ? p.displayName : m.providerCode);
        o.put("spec", specMapOf(m));
        o.put("supportsToolCalling", Boolean.TRUE.equals(specMapOf(m).get("supportsToolCalling")));
        return o;
    }

    public Map<String, Object> runtimeOptions(String featureCode) {
        AiFeature f = AiFeature.require(featureCode);
        List<Map<String, Object>> modelsOut = models.findByModelTypeAndStatusOrderBySortOrderAscIdAsc(f.modelType.code, Constants.NORMAL)
                .stream().map(this::modelOptionVo).toList();
        Long defaultId = bindings.findByFeatureCode(f.code).map(b -> b.modelId).orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("featureCode", f.code);
        m.put("featureLabel", f.label);
        m.put("modelType", f.modelType.code);
        m.put("allowOverride", f.allowOverride);
        m.put("configured", defaultId != null || !modelsOut.isEmpty());
        m.put("defaultModelId", defaultId != null ? defaultId : (modelsOut.isEmpty() ? null : modelsOut.get(0).get("id")));
        m.put("message", modelsOut.isEmpty() ? "尚未配置可用模型，请先在模型库添加" : null);
        m.put("models", modelsOut);
        return m;
    }

    // ---------- 模型库 ----------

    public TableDataInfo<AiModelEntity> pageModels(String modelType, String providerCode, String status,
                                                   int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        Page<AiModelEntity> page = models.search(n(modelType), n(providerCode), n(status), PageRequest.of(pn - 1, ps));
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    /** 供功能绑定下拉：指定类型的启用模型 */
    public List<AiModelEntity> modelOptions(String modelType) {
        return models.findByModelTypeAndStatusOrderBySortOrderAscIdAsc(modelType, Constants.NORMAL);
    }

    public AiModelEntity getModel(Long id) {
        return models.findById(id).orElseThrow(() -> new ServiceException("模型不存在"));
    }

    @Transactional
    public void addModel(AiModelEntity m) {
        if (!StringUtils.hasText(m.modelType)) throw new ServiceException("模型类型必填");
        AiModelType.require(m.modelType);
        if (!StringUtils.hasText(m.providerCode)) throw new ServiceException("供应商必填");
        if (providers.findByCode(m.providerCode).isEmpty()) throw new ServiceException("供应商不存在");
        if (!StringUtils.hasText(m.modelKey)) throw new ServiceException("厂商模型 ID 必填");
        if (!StringUtils.hasText(m.displayName)) throw new ServiceException("显示名必填");
        validateSpec(m.modelType, m.spec);
        m.providerCode = m.providerCode.trim();
        m.modelKey = m.modelKey.trim();
        if (m.sortOrder == null) m.sortOrder = 0;
        if (!StringUtils.hasText(m.status)) m.status = Constants.NORMAL;
        m.createTime = Instant.now();
        try { m.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        models.save(m);
    }

    @Transactional
    public void updateModel(AiModelEntity m) {
        if (m.id == null) throw new ServiceException("id 必填");
        AiModelEntity db = getModel(m.id);
        if (StringUtils.hasText(m.modelKey)) db.modelKey = m.modelKey.trim();
        if (StringUtils.hasText(m.displayName)) db.displayName = m.displayName.trim();
        db.providerCode = m.providerCode != null ? m.providerCode : db.providerCode;
        if (StringUtils.hasText(m.spec)) {
            // 合并语义：保留未在表单展示的已有参数（如 supportsToolCalling），显式传 null 的键视为清空恢复默认
            Map<String, Object> merged = new LinkedHashMap<>(specMapOf(db));
            Map<String, Object> incoming = specMapOf(m);
            for (Map.Entry<String, Object> e : incoming.entrySet()) {
                if (e.getValue() == null) merged.remove(e.getKey());
                else merged.put(e.getKey(), e.getValue());
            }
            String mergedJson;
            try { mergedJson = JSON.writeValueAsString(merged); } catch (Exception e) { mergedJson = m.spec; }
            validateSpec(db.modelType, mergedJson);
            db.spec = mergedJson;
        }
        if (StringUtils.hasText(m.status)) db.status = m.status;
        if (m.sortOrder != null) db.sortOrder = m.sortOrder;
        db.remark = m.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        models.save(db);
    }

    @Transactional
    public void changeModelStatus(Long id, String status) {
        if (!Constants.NORMAL.equals(status) && !Constants.DISABLE.equals(status)) {
            throw new ServiceException("状态只能是 0 或 1");
        }
        AiModelEntity db = getModel(id);
        db.status = status;
        db.updateTime = Instant.now();
        models.save(db);
    }

    @Transactional
    public void deleteModel(Long id) {
        AiModelEntity db = getModel(id);
        // 被功能绑定引用时拒绝
        for (AiFeature f : AiFeature.values()) {
            bindings.findByFeatureCode(f.code).ifPresent(b -> {
                if (db.id.equals(b.modelId)) {
                    throw new ServiceException("模型被功能「" + f.label + "」绑定，请先解绑或改绑");
                }
            });
        }
        models.deleteById(id);
    }

    // ---------- 功能绑定 ----------

    public List<Map<String, Object>> listFeatures() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AiFeature f : AiFeature.values()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", f.code);
            m.put("label", f.label);
            m.put("description", f.description);
            m.put("modelType", f.modelType.code);
            m.put("modelTypeLabel", f.modelType.label);
            m.put("allowOverride", f.allowOverride);
            var binding = bindings.findByFeatureCode(f.code).orElse(null);
            AiModelEntity boundModel = binding != null && binding.modelId != null
                    ? models.findById(binding.modelId).orElse(null) : null;
            if (binding != null) {
                String eff = effectiveBindingEffort(binding);
                m.put("modelId", binding.modelId);
                m.put("disableThinking", "none".equals(eff));
                m.put("reasoningEffort", eff);
                m.put("bound", true);
                m.put("modelName", boundModel != null ? boundModel.displayName + "（" + boundModel.providerCode + "）" : "模型已删除");
            } else {
                m.put("modelId", null);
                m.put("disableThinking", false);
                m.put("reasoningEffort", null);
                m.put("bound", false);
                m.put("modelName", null);
            }
            m.put("model", boundModel != null ? modelVo(boundModel) : null);
            m.put("available", boundModel != null && Constants.NORMAL.equals(boundModel.status));
            m.put("message", boundModel == null ? "未绑定模型" : (Constants.NORMAL.equals(boundModel.status) ? null : "绑定模型已停用"));
            out.add(m);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> bindFeature(String code, Long modelId) {
        AiFeature f = AiFeature.require(code);
        AiModelEntity model = getModel(modelId);
        if (!f.modelType.code.equals(model.modelType)) {
            throw new ServiceException("功能「" + f.label + "」只能绑定 " + f.modelType.label + " 类型模型");
        }
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(f.code).orElseGet(() -> {
            AiFeatureBindingEntity b = new AiFeatureBindingEntity();
            b.featureCode = f.code;
            b.createTime = Instant.now();
            try { b.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
            return b;
        });
        binding.modelId = modelId;
        binding.updateTime = Instant.now();
        bindings.save(binding);
        return featureVo(f);
    }

    @Transactional
    public Map<String, Object> updateThinking(String code, boolean disableThinking) {
        AiFeature f = AiFeature.require(code);
        if (f.modelType != AiModelType.CHAT) {
            throw new ServiceException("仅对话类功能支持思考开关");
        }
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(f.code)
                .orElseThrow(() -> new ServiceException("功能未绑定模型，请先绑定"));
        // 旧布尔接口保持可用：关闭思考映射为 none 档
        binding.reasoningEffort = disableThinking ? "none" : null;
        binding.disableThinking = disableThinking ? "1" : "0";
        binding.updateTime = Instant.now();
        bindings.save(binding);
        return featureVo(f);
    }

    @Transactional
    public Map<String, Object> updateReasoningEffort(String code, String reasoningEffort) {
        AiFeature f = AiFeature.require(code);
        if (f.modelType != AiModelType.CHAT) {
            throw new ServiceException("仅对话类功能支持设置思考力度");
        }
        String eff = reasoningEffort == null ? null : reasoningEffort.trim().toLowerCase();
        if (eff != null && (eff.isEmpty() || "default".equals(eff))) eff = null;
        if (eff != null && !com.workbench.api.kb.AiChatModelResolver.SUPPORTED_EFFORTS.contains(eff)) {
            throw new ServiceException("思考力度仅支持 none / low / medium / high / xhigh / max，或留空使用默认");
        }
        AiFeatureBindingEntity binding = bindings.findByFeatureCode(f.code)
                .orElseThrow(() -> new ServiceException("功能未绑定模型，请先绑定"));
        binding.reasoningEffort = eff;
        binding.disableThinking = "none".equals(eff) ? "1" : "0";
        binding.updateTime = Instant.now();
        bindings.save(binding);
        return featureVo(f);
    }

    private static String effectiveBindingEffort(AiFeatureBindingEntity binding) {
        if (StringUtils.hasText(binding.reasoningEffort)) return binding.reasoningEffort.trim();
        return "1".equals(binding.disableThinking) ? "none" : null;
    }

    private Map<String, Object> featureVo(AiFeature f) {
        for (Map<String, Object> m : listFeatures()) {
            if (f.code.equals(m.get("code"))) return m;
        }
        return Map.of();
    }

    // ---------- AI Skills ----------

    public TableDataInfo<AiSkillEntity> pageSkills(String name, int pageNum, int pageSize) {
        int pn = Math.max(pageNum, 1);
        int ps = Math.min(Math.max(pageSize, 1), 100);
        List<AiSkillEntity> all = skills.findAll().stream()
                .sorted(Comparator.comparing((AiSkillEntity s) -> s.sortOrder == null ? 0 : s.sortOrder)
                        .thenComparing(s -> s.id == null ? 0L : s.id))
                .filter(s -> !StringUtils.hasText(name) || (s.name != null && s.name.contains(name.trim())))
                .toList();
        int from = Math.min((pn - 1) * ps, all.size());
        int to = Math.min(from + ps, all.size());
        return TableDataInfo.of(all.subList(from, to), all.size());
    }

    public AiSkillEntity getSkill(Long id) {
        return skills.findById(id).orElseThrow(() -> new ServiceException("Skill 不存在"));
    }

    @Transactional
    public void addSkill(AiSkillEntity s) {
        if (!StringUtils.hasText(s.name) || !s.name.matches("[a-z0-9_-]{2,64}")) {
            throw new ServiceException("名称须为 2-64 位小写字母/数字/下划线/中划线");
        }
        if (!StringUtils.hasText(s.content)) throw new ServiceException("内容必填");
        if (skills.existsByName(s.name)) throw new ServiceException("Skill 名称已存在");
        if (s.sortOrder == null) s.sortOrder = 0;
        if (s.enabled == null) s.enabled = true;
        if (s.autoTrigger == null) s.autoTrigger = true;
        s.createTime = Instant.now();
        try { s.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        skills.save(s);
        skillRegistry.refresh();
    }

    @Transactional
    public void updateSkill(AiSkillEntity s) {
        if (s.id == null) throw new ServiceException("id 必填");
        AiSkillEntity db = getSkill(s.id);
        if (StringUtils.hasText(s.name) && !s.name.equals(db.name)) {
            if (skills.existsByName(s.name)) throw new ServiceException("Skill 名称已存在");
            db.name = s.name.trim();
        }
        if (s.description != null) db.description = s.description;
        if (StringUtils.hasText(s.content)) db.content = s.content;
        if (s.enabled != null) db.enabled = s.enabled;
        if (s.autoTrigger != null) db.autoTrigger = s.autoTrigger;
        if (s.sortOrder != null) db.sortOrder = s.sortOrder;
        if (s.remark != null) db.remark = s.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        skills.save(db);
        skillRegistry.refresh();
    }

    @Transactional
    public void changeSkillEnabled(Long id, boolean enabled) {
        AiSkillEntity db = getSkill(id);
        db.enabled = enabled;
        db.updateTime = Instant.now();
        skills.save(db);
        skillRegistry.refresh();
    }

    @Transactional
    public void deleteSkill(Long id) {
        skills.deleteById(id);
        skillRegistry.refresh();
    }

    private void validateSpec(String modelType, String spec) {
        if (!StringUtils.hasText(spec)) return;
        try {
            new com.fasterxml.jackson.databind.ObjectMapper().readTree(spec);
        } catch (Exception e) {
            throw new ServiceException("spec 不是合法 JSON：" + e.getMessage());
        }
    }

    private static String n(String s) {
        return s == null ? "" : s.trim();
    }
}
