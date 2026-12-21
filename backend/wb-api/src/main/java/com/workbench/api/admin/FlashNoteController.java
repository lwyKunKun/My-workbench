package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.FlashNoteEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 闪念/笔记（对齐 personal-work /flash/note）。 */
@RestController
@RequestMapping("/flash/note")
public class FlashNoteController {

    private final FlashNoteService notes;

    public FlashNoteController(FlashNoteService notes) {
        this.notes = notes;
    }

    @GetMapping("/list")
    public TableDataInfo<FlashNoteEntity> list(
            @RequestParam(required = false) String noteType,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "20") int pageSize) {
        SecurityUtils.getLoginUser();
        return notes.page(noteType, keyword, pageNum, pageSize);
    }

    @GetMapping("/{id:\\d+}")
    public R<FlashNoteEntity> get(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.get(id));
    }

    @Log(title = "闪念笔记", businessType = "INSERT")
    @PostMapping
    public R<FlashNoteEntity> add(@RequestBody FlashNoteEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(notes.add(body));
    }

    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping
    public R<FlashNoteEntity> edit(@RequestBody FlashNoteEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(notes.update(body));
    }

    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping("/{id:\\d+}/pin")
    public R<Void> pin(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        notes.togglePin(id);
        return R.ok();
    }

    /** 闪念 → 笔记 */
    @Log(title = "闪念笔记", businessType = "UPDATE")
    @PutMapping("/{id:\\d+}/convert")
    public R<FlashNoteEntity> convert(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.convert(id));
    }

    @Log(title = "闪念笔记", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        notes.removeIds(ids);
        return R.ok();
    }

    /** AI 合并多条闪念为一篇笔记 */
    @Log(title = "闪念合并", businessType = "INSERT")
    @PostMapping("/merge")
    public R<FlashNoteEntity> merge(@RequestBody Map<String, List<Long>> body) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.merge(body.get("ids")));
    }

    /** AI 整理单篇 */
    @Log(title = "笔记整理", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/organize")
    public R<FlashNoteEntity> organize(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.organize(id));
    }

    @GetMapping("/tags")
    public R<List<Map<String, Object>>> tags() {
        SecurityUtils.getLoginUser();
        return R.ok(notes.tagSummary());
    }

    /** 双链：出链 + 入链 */
    @GetMapping("/refs")
    public R<Map<String, Object>> refs(@RequestParam Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notes.refs(id));
    }
}
