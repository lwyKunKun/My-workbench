package com.workbench.api.admin;

import com.workbench.api.ai.AiCatalog;
import com.workbench.api.ai.AiCatalog.AiFeature;
import com.workbench.api.ai.AiCatalog.AiModelType;
import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.ai.AiModelEntity;
import com.workbench.infra.ai.AiProviderEntity;
import com.workbench.infra.ai.AiSkillEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** AI 模型中心（对齐 personal-work：/ai/provider /ai/model /ai/feature /ai/skill）。 */
@RestController
public class AiModelCenterController {

    private final AiModelCenterService center;

    public AiModelCenterController(AiModelCenterService center) {
        this.center = center;
    }

    // ---------- 供应商 ----------

    @GetMapping("/ai/provider/list")
    public R<List<Map<String, Object>>> providerList(
            @RequestParam(required = false) String status) {
        SecurityUtils.getLoginUser();
        return R.ok(center.providerVos(status));
    }

    @Log(title = "AI 供应商状态", businessType = "UPDATE")
    @PutMapping("/ai/provider/{id:\\d+}/status")
    public R<Void> providerStatus(@PathVariable Long id, @RequestParam String status) {
        SecurityUtils.getLoginUser();
        center.changeProviderStatus(id, status);
        return R.ok();
    }

    @Log(title = "AI 供应商", businessType = "INSERT")
    @PostMapping("/ai/provider")
    public R<Map<String, Object>> providerAdd(@RequestBody AiProviderEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.addProvider(body);
        return R.ok(center.providerVoById(body.id));
    }

    @Log(title = "AI 供应商", businessType = "UPDATE")
    @PutMapping("/ai/provider")
    public R<Map<String, Object>> providerEdit(@RequestBody AiProviderEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.updateProvider(body);
        return R.ok(center.providerVoById(body.id));
    }

    @Log(title = "AI 供应商", businessType = "DELETE")
    @DeleteMapping("/ai/provider/{id:\\d+}")
    public R<Void> providerRemove(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        center.deleteProvider(id);
        return R.ok();
    }

    // ---------- 模型库 ----------

    @GetMapping("/ai/model/list")
    public TableDataInfo<Map<String, Object>> modelList(
            @RequestParam(required = false) String modelType,
            @RequestParam(required = false) String providerCode,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return center.pageModelVos(modelType, providerCode, status, keyword, pageNum, pageSize);
    }

    /** 供功能绑定/临时选模型的下拉（指定类型启用模型） */
    @GetMapping("/ai/model/options")
    public R<Object> modelOptions(@RequestParam(required = false) String modelType,
                                  @RequestParam(required = false) String feature) {
        SecurityUtils.getLoginUser();
        if (feature != null && !feature.isBlank()) {
            return R.ok(center.runtimeOptions(feature));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (AiModelEntity m : center.modelOptions(modelType)) {
            out.add(center.modelOptionVo(m));
        }
        return R.ok(out);
    }

    /** 元数据：协议/模型类型/功能目录（前端下拉与文案用） */
    @GetMapping("/ai/model/meta")
    public R<Map<String, Object>> meta() {
        SecurityUtils.getLoginUser();
        Map<String, Object> m = new LinkedHashMap<>();
        List<Map<String, String>> protocols = new ArrayList<>();
        protocols.add(Map.of("code", "openai-chat", "label", "OpenAI 兼容对话", "modelType", "chat"));
        protocols.add(Map.of("code", "openai-image", "label", "OpenAI 绘画 (images/generations)", "modelType", "image"));
        protocols.add(Map.of("code", "zhipu", "label", "智谱 AI", "modelType", "chat"));
        protocols.add(Map.of("code", "volc", "label", "火山方舟", "modelType", "chat"));
        protocols.add(Map.of("code", "minimax", "label", "MiniMax", "modelType", "chat"));
        protocols.add(Map.of("code", "openrouter", "label", "OpenRouter", "modelType", "chat"));
        m.put("protocols", protocols);
        List<Map<String, Object>> types = new ArrayList<>();
        for (AiModelType t : AiModelType.values()) {
            types.add(Map.of("code", t.code, "label", t.label));
        }
        m.put("modelTypes", types);
        m.put("types", types);
        m.put("features", center.listFeatures());
        return R.ok(m);
    }

    @GetMapping("/ai/model/{id:\\d+}")
    public R<Map<String, Object>> modelGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(center.modelVo(center.getModel(id)));
    }

    @Log(title = "AI 模型", businessType = "INSERT")
    @PostMapping("/ai/model")
    public R<Map<String, Object>> modelAdd(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        AiModelEntity m = center.toModelEntity(body);
        center.addModel(m);
        return R.ok(center.modelVo(m));
    }

    @Log(title = "AI 模型", businessType = "UPDATE")
    @PutMapping("/ai/model")
    public R<Map<String, Object>> modelEdit(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        AiModelEntity m = center.toModelEntity(body);
        center.updateModel(m);
        return R.ok(center.modelVo(center.getModel(m.id)));
    }

    @Log(title = "AI 模型", businessType = "UPDATE")
    @PutMapping("/ai/model/{id:\\d+}/status")
    public R<Void> modelStatus(@PathVariable Long id, @RequestParam String status) {
        SecurityUtils.getLoginUser();
        center.changeModelStatus(id, status);
        return R.ok();
    }

    @Log(title = "AI 模型", businessType = "DELETE")
    @DeleteMapping("/ai/model/{id:\\d+}")
    public R<Void> modelRemove(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        center.deleteModel(id);
        return R.ok();
    }

    // ---------- 功能绑定 ----------

    @GetMapping("/ai/feature/list")
    public R<List<Map<String, Object>>> featureList() {
        SecurityUtils.getLoginUser();
        return R.ok(center.listFeatures());
    }

    @Log(title = "AI 功能模型", businessType = "UPDATE")
    @PutMapping("/ai/feature/{code}")
    public R<Map<String, Object>> featureBind(@PathVariable String code, @RequestParam Long modelId) {
        SecurityUtils.getLoginUser();
        return R.ok(center.bindFeature(code, modelId));
    }

    @Log(title = "AI 功能思考模式", businessType = "UPDATE")
    @PutMapping("/ai/feature/{code}/thinking")
    public R<Map<String, Object>> featureThinking(@PathVariable String code,
                                                  @RequestParam boolean disableThinking) {
        SecurityUtils.getLoginUser();
        return R.ok(center.updateThinking(code, disableThinking));
    }

    @Log(title = "AI 功能思考力度", businessType = "UPDATE")
    @PutMapping("/ai/feature/{code}/reasoning-effort")
    public R<Map<String, Object>> featureReasoningEffort(@PathVariable String code,
                                                         @RequestParam(required = false) String reasoningEffort) {
        SecurityUtils.getLoginUser();
        return R.ok(center.updateReasoningEffort(code, reasoningEffort));
    }

    // ---------- AI Skills ----------

    @GetMapping("/ai/skill/list")
    public TableDataInfo<AiSkillEntity> skillList(
            @RequestParam(required = false) String name,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return center.pageSkills(name, pageNum, pageSize);
    }

    @GetMapping("/ai/skill/{id:\\d+}")
    public R<AiSkillEntity> skillGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(center.getSkill(id));
    }

    @Log(title = "AI Skill", businessType = "INSERT")
    @PostMapping("/ai/skill")
    public R<AiSkillEntity> skillAdd(@RequestBody AiSkillEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.addSkill(body);
        return R.ok(center.getSkill(body.id));
    }

    @Log(title = "AI Skill", businessType = "UPDATE")
    @PutMapping("/ai/skill/{id:\\d+}")
    public R<AiSkillEntity> skillEditById(@PathVariable Long id, @RequestBody AiSkillEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        body.id = id;
        center.updateSkill(body);
        return R.ok(center.getSkill(id));
    }

    @Log(title = "AI Skill", businessType = "UPDATE")
    @PutMapping("/ai/skill")
    public R<AiSkillEntity> skillEdit(@RequestBody AiSkillEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.updateSkill(body);
        return R.ok(center.getSkill(body.id));
    }

    @Log(title = "AI Skill", businessType = "UPDATE")
    @PutMapping("/ai/skill/{id:\\d+}/enabled")
    public R<Void> skillEnabled(@PathVariable Long id, @RequestParam boolean enabled) {
        SecurityUtils.getLoginUser();
        center.changeSkillEnabled(id, enabled);
        return R.ok();
    }

    @Log(title = "AI Skill", businessType = "DELETE")
    @DeleteMapping("/ai/skill/{id:\\d+}")
    public R<Void> skillRemove(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        center.deleteSkill(id);
        return R.ok();
    }
}
