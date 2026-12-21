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

/** AI 模型中心：供应商 / 模型库 / 功能绑定 / Skills（移植 personal-work 模型中心）。 */
@Service
public class AiModelCenterService {
    private final AiProviderJpa providers;
    private final AiModelJpa models;
    private final AiFeatureBindingJpa bindings;
    private final AiSkillJpa skills;

    public AiModelCenterService(AiProviderJpa providers, AiModelJpa models,
                                AiFeatureBindingJpa bindings, AiSkillJpa skills) {
        this.providers = providers;
        this.models = models;
        this.bindings = bindings;
        this.skills = skills;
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
            validateSpec(db.modelType, m.spec);
            db.spec = m.spec;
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
            m.put("allowOverride", f.allowOverride);
            var binding = bindings.findByFeatureCode(f.code).orElse(null);
            if (binding != null) {
                m.put("modelId", binding.modelId);
                m.put("disableThinking", binding.disableThinking);
                m.put("bound", true);
                models.findById(binding.modelId).ifPresentOrElse(
                        model -> m.put("modelName", model.displayName + "（" + model.providerCode + "）"),
                        () -> m.put("modelName", "模型已删除"));
            } else {
                m.put("modelId", null);
                m.put("disableThinking", "0");
                m.put("bound", false);
                m.put("modelName", null);
            }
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
        binding.disableThinking = disableThinking ? "1" : "0";
        binding.updateTime = Instant.now();
        bindings.save(binding);
        return featureVo(f);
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
        s.createTime = Instant.now();
        try { s.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        skills.save(s);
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
        if (s.sortOrder != null) db.sortOrder = s.sortOrder;
        db.remark = s.remark;
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        skills.save(db);
    }

    @Transactional
    public void changeSkillEnabled(Long id, boolean enabled) {
        AiSkillEntity db = getSkill(id);
        db.enabled = enabled;
        db.updateTime = Instant.now();
        skills.save(db);
    }

    @Transactional
    public void deleteSkill(Long id) {
        skills.deleteById(id);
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
