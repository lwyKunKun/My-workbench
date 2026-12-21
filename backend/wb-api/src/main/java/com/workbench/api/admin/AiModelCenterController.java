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
    public R<List<AiProviderEntity>> providerList(
            @RequestParam(required = false) String status) {
        SecurityUtils.getLoginUser();
        return R.ok(center.listProviders(status));
    }

    @Log(title = "AI 供应商", businessType = "INSERT")
    @PostMapping("/ai/provider")
    public R<Void> providerAdd(@RequestBody AiProviderEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.addProvider(body);
        return R.ok();
    }

    @Log(title = "AI 供应商", businessType = "UPDATE")
    @PutMapping("/ai/provider")
    public R<Void> providerEdit(@RequestBody AiProviderEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.updateProvider(body);
        return R.ok();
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
    public TableDataInfo<AiModelEntity> modelList(
            @RequestParam(required = false) String modelType,
            @RequestParam(required = false) String providerCode,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return center.pageModels(modelType, providerCode, status, pageNum, pageSize);
    }

    /** 供功能绑定/临时选模型的下拉（指定类型启用模型） */
    @GetMapping("/ai/model/options")
    public R<List<Map<String, Object>>> modelOptions(@RequestParam String modelType) {
        SecurityUtils.getLoginUser();
        List<Map<String, Object>> out = new ArrayList<>();
        for (AiModelEntity m : center.modelOptions(modelType)) {
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", m.id);
            o.put("displayName", m.displayName);
            o.put("providerCode", m.providerCode);
            o.put("modelKey", m.modelKey);
            out.add(o);
        }
        return R.ok(out);
    }

    /** 元数据：协议/模型类型/功能目录（前端下拉与文案用） */
    @GetMapping("/ai/model/meta")
    public R<Map<String, Object>> meta() {
        SecurityUtils.getLoginUser();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("protocols", AiCatalog.PROTOCOLS);
        List<Map<String, Object>> types = new ArrayList<>();
        for (AiModelType t : AiModelType.values()) {
            types.add(Map.of("code", t.code, "label", t.label));
        }
        m.put("modelTypes", types);
        m.put("features", center.listFeatures());
        return R.ok(m);
    }

    @GetMapping("/ai/model/{id:\\d+}")
    public R<AiModelEntity> modelGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(center.getModel(id));
    }

    @Log(title = "AI 模型", businessType = "INSERT")
    @PostMapping("/ai/model")
    public R<Void> modelAdd(@RequestBody AiModelEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.addModel(body);
        return R.ok();
    }

    @Log(title = "AI 模型", businessType = "UPDATE")
    @PutMapping("/ai/model")
    public R<Void> modelEdit(@RequestBody AiModelEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.updateModel(body);
        return R.ok();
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
    public R<Void> skillAdd(@RequestBody AiSkillEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.addSkill(body);
        return R.ok();
    }

    @Log(title = "AI Skill", businessType = "UPDATE")
    @PutMapping("/ai/skill")
    public R<Void> skillEdit(@RequestBody AiSkillEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        center.updateSkill(body);
        return R.ok();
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
