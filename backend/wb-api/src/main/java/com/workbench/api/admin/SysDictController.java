package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.infra.sys.SysDictDataEntity;
import com.workbench.infra.sys.SysDictTypeEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/system/dict")
public class SysDictController {
    private final DictService dicts;

    public SysDictController(DictService dicts) { this.dicts = dicts; }

    @GetMapping("/type/list")
    public R<List<SysDictTypeEntity>> typeList(
            @RequestParam(required = false) String dictName,
            @RequestParam(required = false) String status) {
        SecurityUtils.getLoginUser();
        return R.ok(dicts.listTypes(dictName, status));
    }

    @GetMapping("/type/optionselect")
    public R<List<SysDictTypeEntity>> typeOptionselect(
            @RequestParam(required = false) String dictName,
            @RequestParam(required = false) String status) {
        return typeList(dictName, status);
    }

    @GetMapping("/data/list")
    public TableDataInfo<SysDictDataEntity> dataList(
            @RequestParam(required = false) String dictType,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return dicts.pageData(dictType, pageNum, pageSize);
    }

    @GetMapping("/type/page")
    public TableDataInfo<SysDictTypeEntity> typePage(
            @RequestParam(required = false) String dictName,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return dicts.pageTypes(dictName, status, pageNum, pageSize);
    }

    @GetMapping("/type/{id:\\d+}")
    public R<SysDictTypeEntity> typeGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(dicts.getType(id));
    }

    @Log(title = "字典类型", businessType = "INSERT")
    @PostMapping("/type")
    public R<Void> typeAdd(@RequestBody SysDictTypeEntity body) {
        SecurityUtils.getLoginUser();
        dicts.addType(body);
        return R.ok();
    }

    @Log(title = "字典类型", businessType = "UPDATE")
    @PutMapping("/type")
    public R<Void> typeEdit(@RequestBody SysDictTypeEntity body) {
        SecurityUtils.getLoginUser();
        dicts.updateType(body);
        return R.ok();
    }

    @Log(title = "字典类型", businessType = "DELETE")
    @DeleteMapping("/type/{ids}")
    public R<Void> typeRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        dicts.deleteTypes(parseIds(ids));
        return R.ok();
    }

    @GetMapping("/data/type/{dictType}")
    public R<List<SysDictDataEntity>> dataByType(@PathVariable String dictType) {
        SecurityUtils.getLoginUser();
        return R.ok(dicts.listData(dictType));
    }

    @GetMapping("/data/{id:\\d+}")
    public R<SysDictDataEntity> dataGet(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(dicts.getData(id));
    }

    @Log(title = "字典数据", businessType = "INSERT")
    @PostMapping("/data")
    public R<Void> dataAdd(@RequestBody SysDictDataEntity body) {
        SecurityUtils.getLoginUser();
        dicts.addData(body);
        return R.ok();
    }

    @Log(title = "字典数据", businessType = "UPDATE")
    @PutMapping("/data")
    public R<Void> dataEdit(@RequestBody SysDictDataEntity body) {
        SecurityUtils.getLoginUser();
        dicts.updateData(body);
        return R.ok();
    }

    @Log(title = "字典数据", businessType = "DELETE")
    @DeleteMapping("/data/{ids}")
    public R<Void> dataRemove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        dicts.deleteData(parseIds(ids));
        return R.ok();
    }

    private static Long[] parseIds(String ids) {
        return Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
    }
}
