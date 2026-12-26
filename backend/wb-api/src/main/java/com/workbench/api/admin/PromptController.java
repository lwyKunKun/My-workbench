package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.prompt.PromptCategoryEntity;
import com.workbench.infra.prompt.PromptInfoEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;

/** 提示词管理（移植 personal-work：/prompt/category + /prompt/info）。 */
@RestController
public class PromptController {

    private final PromptService prompts;

    public PromptController(PromptService prompts) {
        this.prompts = prompts;
    }

    // ---------- 提示词分类（扁平结构，不分页） ----------

    @GetMapping("/prompt/category/list")
    public R<List<PromptCategoryEntity>> categoryList(
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String status) {
        SecurityUtils.getLoginUser();
        return R.ok(prompts.listCategories(name, status));
    }

    @GetMapping("/prompt/category/{id:\\d+}")
    public R<PromptCategoryEntity> categoryGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(prompts.getCategory(id));
    }

    @Log(title = "提示词分类", businessType = "INSERT")
    @PostMapping("/prompt/category")
    public R<Void> categoryAdd(@RequestBody PromptCategoryEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        prompts.addCategory(body);
        return R.ok();
    }

    @Log(title = "提示词分类", businessType = "UPDATE")
    @PutMapping("/prompt/category")
    public R<Void> categoryEdit(@RequestBody java.util.Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        prompts.updateCategory(body);
        return R.ok();
    }

    @Log(title = "提示词分类", businessType = "DELETE")
    @DeleteMapping("/prompt/category/{ids}")
    public R<Void> categoryRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        prompts.deleteCategories(parseIds(ids));
        return R.ok();
    }

    // ---------- 提示词（分页） ----------

    @GetMapping("/prompt/info/list")
    public TableDataInfo<PromptInfoEntity> list(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String promptType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String isPublic,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return prompts.pagePrompts(title, categoryId, promptType, status, isPublic, pageNum, pageSize);
    }

    /** 详情含图片与链接，供编辑回显 */
    @GetMapping("/prompt/info/{id:\\d+}")
    public R<PromptInfoEntity> getInfo(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(prompts.getPrompt(id));
    }

    @Log(title = "提示词", businessType = "INSERT")
    @PostMapping("/prompt/info")
    public R<Void> add(@RequestBody PromptInfoEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        prompts.addPrompt(body);
        return R.ok();
    }

    @Log(title = "提示词", businessType = "UPDATE")
    @PutMapping("/prompt/info")
    public R<Void> edit(@RequestBody java.util.Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        prompts.updatePrompt(body);
        return R.ok();
    }

    @Log(title = "提示词", businessType = "DELETE")
    @DeleteMapping("/prompt/info/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        prompts.deletePrompts(parseIds(ids));
        return R.ok();
    }

    private static Long[] parseIds(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toArray(Long[]::new);
    }
}
