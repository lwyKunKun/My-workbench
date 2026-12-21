package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysMenuEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 菜单管理 —— 路径对齐 personal-work：/system/menu/**
 */
@RestController
@RequestMapping("/system/menu")
public class SysMenuController {

    private final SysMenuService menus;

    public SysMenuController(SysMenuService menus) {
        this.menus = menus;
    }

    @GetMapping("/list")
    public R<List<SysMenuEntity>> list(
            @RequestParam(required = false) String menuName,
            @RequestParam(required = false) String status) {
        SecurityUtils.getLoginUser();
        return R.ok(menus.selectMenuListAll(menuName, status));
    }

    @GetMapping("/{menuId}")
    public R<SysMenuEntity> getInfo(@PathVariable Long menuId) {
        SecurityUtils.getLoginUser();
        return R.ok(menus.selectById(menuId));
    }

    @GetMapping("/treeselect")
    public R<List<Map<String, Object>>> treeselect() {
        SecurityUtils.getLoginUser();
        return R.ok(menus.buildMenuTreeSelect(menus.selectMenuTreeAll()));
    }

    @Log(title = "菜单管理", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody SysMenuEntity menu) {
        SecurityUtils.getLoginUser();
        if (menu == null) throw new ServiceException("请求体不能为空");
        menus.insert(menu);
        return R.ok();
    }

    @Log(title = "菜单管理", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody SysMenuEntity menu) {
        SecurityUtils.getLoginUser();
        if (menu == null || menu.menuId == null) throw new ServiceException("menuId 必填");
        menus.update(menu);
        return R.ok();
    }

    @Log(title = "菜单管理", businessType = "DELETE")
    @DeleteMapping("/{menuId}")
    public R<Void> remove(@PathVariable Long menuId) {
        SecurityUtils.getLoginUser();
        menus.deleteById(menuId);
        return R.ok();
    }
}
