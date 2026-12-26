package com.workbench.api.admin;

import com.workbench.common.constant.Constants;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.sys.SysMenuEntity;
import com.workbench.infra.sys.SysMenuJpa;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/** 菜单树 / 权限 / 动态路由 / CRUD。 */
@Service
public class SysMenuService {
    private static final String TYPE_DIR = "M";
    private static final String TYPE_MENU = "C";
    private static final String TYPE_BTN = "F";
    private static final String LAYOUT = "Layout";
    private static final String PARENT_VIEW = "ParentView";

    private final SysMenuJpa menus;

    public SysMenuService(SysMenuJpa menus) {
        this.menus = menus;
    }

    public List<SysMenuEntity> selectMenuTreeAll() {
        List<SysMenuEntity> all = menus.findByStatusOrderByParentIdAscOrderNumAsc(Constants.NORMAL)
                .stream()
                .filter(m -> TYPE_DIR.equals(m.menuType) || TYPE_MENU.equals(m.menuType))
                .toList();
        return buildTree(all);
    }

    public Set<String> selectMenuPerms() {
        return menus.findByStatusOrderByParentIdAscOrderNumAsc(Constants.NORMAL).stream()
                .map(m -> m.perms)
                .filter(StringUtils::hasText)
                .flatMap(p -> Arrays.stream(p.trim().split(",")))
                .map(String::trim)
                .filter(StringUtils::hasText)
                .collect(Collectors.toSet());
    }

    public List<SysMenuEntity> selectMenuList(String menuName, String status) {
        return menus.findByStatusOrderByParentIdAscOrderNumAsc(
                        StringUtils.hasText(status) ? status : Constants.NORMAL)
                .stream()
                .filter(m -> !StringUtils.hasText(menuName)
                        || (m.menuName != null && m.menuName.contains(menuName.trim())))
                .toList();
    }

    /** 管理列表：含全部状态（不过滤 status=0），方便停用菜单也能看见。 */
    public List<SysMenuEntity> selectMenuListAll(String menuName, String status) {
        List<SysMenuEntity> all = menus.findAll().stream()
                .sorted(Comparator
                        .comparing((SysMenuEntity m) -> m.parentId == null ? 0L : m.parentId)
                        .thenComparing(m -> m.orderNum == null ? 0 : m.orderNum)
                        .thenComparing(m -> m.menuId == null ? 0L : m.menuId))
                .toList();
        return all.stream()
                .filter(m -> !StringUtils.hasText(status) || status.equals(m.status))
                .filter(m -> !StringUtils.hasText(menuName)
                        || (m.menuName != null && m.menuName.contains(menuName.trim())))
                .toList();
    }

    public SysMenuEntity selectById(Long menuId) {
        return menus.findById(menuId).orElseThrow(() -> new ServiceException("菜单不存在"));
    }

    public List<Map<String, Object>> buildMenuTreeSelect(List<SysMenuEntity> tree) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (SysMenuEntity m : tree) {
            Map<String, Object> node = new LinkedHashMap<>();
            node.put("id", m.menuId);
            node.put("label", m.menuName);
            if (m.children != null && !m.children.isEmpty()) {
                node.put("children", buildMenuTreeSelect(m.children));
            }
            out.add(node);
        }
        return out;
    }

    @Transactional
    public void insert(SysMenuEntity menu) {
        validateMenu(menu, true);
        if (menu.parentId == null) menu.parentId = 0L;
        if (menu.orderNum == null) menu.orderNum = 0;
        if (!StringUtils.hasText(menu.visible)) menu.visible = Constants.NORMAL;
        if (!StringUtils.hasText(menu.status)) menu.status = Constants.NORMAL;
        if (menu.parentId != 0L && menus.findById(menu.parentId).isEmpty()) {
            throw new ServiceException("父菜单不存在");
        }
        checkSiblingNameUnique(menu.menuName, menu.parentId, null);
        menu.createTime = Instant.now();
        menus.save(menu);
    }

    @Transactional
    public void update(SysMenuEntity menu) {
        if (menu.menuId == null) throw new ServiceException("菜单 ID 必填");
        validateMenu(menu, false);
        if (Objects.equals(menu.menuId, menu.parentId)) {
            throw new ServiceException("上级菜单不能选择自己");
        }
        SysMenuEntity db = selectById(menu.menuId);
        checkSiblingNameUnique(menu.menuName, menu.parentId == null ? 0L : menu.parentId, menu.menuId);
        db.menuName = menu.menuName;
        db.parentId = menu.parentId == null ? 0L : menu.parentId;
        db.orderNum = menu.orderNum == null ? 0 : menu.orderNum;
        db.path = menu.path;
        db.component = menu.component;
        db.query = menu.query;
        db.routeName = menu.routeName;
        db.isFrame = menu.isFrame;
        db.isCache = menu.isCache;
        db.menuType = menu.menuType;
        db.visible = menu.visible;
        db.status = menu.status;
        db.perms = menu.perms;
        db.icon = menu.icon;
        menus.save(db);
    }

    @Transactional
    public void deleteById(Long menuId) {
        List<SysMenuEntity> all = menus.findAll();
        boolean hasChild = all.stream().anyMatch(m -> Objects.equals(menuId, m.parentId));
        if (hasChild) throw new ServiceException("存在子菜单,不允许删除");
        menus.deleteById(menuId);
    }

    public List<RouterVo> buildMenus(List<SysMenuEntity> tree) {
        List<RouterVo> routers = new LinkedList<>();
        for (SysMenuEntity menu : tree) {
            RouterVo router = new RouterVo();
            router.hidden = Constants.DISABLE.equals(menu.visible);
            router.name = routeName(menu);
            router.path = routerPath(menu);
            router.component = component(menu);
            router.query = menu.query;
            router.meta = new RouterVo.MetaVo(menu.menuName, menu.icon, menu.isCache != null && menu.isCache == 1);

            List<SysMenuEntity> children = menu.children == null ? List.of() : menu.children;
            if (!children.isEmpty() && TYPE_DIR.equals(menu.menuType)) {
                router.alwaysShow = true;
                router.redirect = "noRedirect";
                router.children = buildMenus(children);
            } else if (isMenuFrame(menu)) {
                router.meta = null;
                RouterVo child = new RouterVo();
                child.path = menu.path;
                child.component = menu.component;
                child.name = capitalize(menu.path);
                child.meta = new RouterVo.MetaVo(menu.menuName, menu.icon, false);
                child.query = menu.query;
                router.children = List.of(child);
            }
            routers.add(router);
        }
        return routers;
    }


    /**
     * 批量拖拽排序：更新同级 orderNum（可选同步 parentId，便于日后跨级）。
     * items 按新顺序传入；orderNum 由调用方给出最终值。
     */
    @Transactional
    public void sortMenus(List<MenuSortItem> items) {
        if (items == null || items.isEmpty()) {
            throw new ServiceException("排序项不能为空");
        }
        for (MenuSortItem item : items) {
            if (item == null || item.menuId == null) {
                throw new ServiceException("menuId 必填");
            }
            SysMenuEntity db = selectById(item.menuId);
            if (item.parentId != null) {
                if (Objects.equals(item.menuId, item.parentId)) {
                    throw new ServiceException("上级菜单不能选择自己");
                }
                if (item.parentId != 0L && menus.findById(item.parentId).isEmpty()) {
                    throw new ServiceException("父菜单不存在: " + item.parentId);
                }
                db.parentId = item.parentId;
            }
            db.orderNum = item.orderNum == null ? 0 : item.orderNum;
            menus.save(db);
        }
    }

    /** 菜单排序请求项 */
    public static class MenuSortItem {
        public Long menuId;
        public Integer orderNum;
        public Long parentId;
    }

    private void validateMenu(SysMenuEntity menu, boolean creating) {
        if (!StringUtils.hasText(menu.menuName)) throw new ServiceException("菜单名称不能为空");
        if (!StringUtils.hasText(menu.menuType)
                || !(TYPE_DIR.equals(menu.menuType) || TYPE_MENU.equals(menu.menuType) || TYPE_BTN.equals(menu.menuType))) {
            throw new ServiceException("菜单类型须为 M/C/F");
        }
        if (TYPE_MENU.equals(menu.menuType) && !StringUtils.hasText(menu.path)) {
            throw new ServiceException("菜单路由 path 不能为空");
        }
    }

    /** 同一上级下菜单名称不允许重复（对齐 RuoYi checkMenuNameUnique） */
    private void checkSiblingNameUnique(String menuName, Long parentId, Long excludeId) {
        boolean dup = menus.findAll().stream().anyMatch(m ->
                menuName.equals(m.menuName)
                        && Objects.equals(m.parentId == null ? 0L : m.parentId, parentId == null ? 0L : parentId)
                        && !Objects.equals(m.menuId, excludeId));
        if (dup) throw new ServiceException("同级下已存在同名菜单「" + menuName + "」");
    }

    private List<SysMenuEntity> buildTree(List<SysMenuEntity> list) {
        Map<Long, SysMenuEntity> map = new LinkedHashMap<>();
        for (SysMenuEntity m : list) {
            m.children = new ArrayList<>();
            map.put(m.menuId, m);
        }
        List<SysMenuEntity> roots = new ArrayList<>();
        for (SysMenuEntity m : list) {
            Long pid = m.parentId == null ? 0L : m.parentId;
            if (pid == 0L || !map.containsKey(pid)) {
                roots.add(m);
            } else {
                map.get(pid).children.add(m);
            }
        }
        sortTree(roots);
        return roots;
    }

    private void sortTree(List<SysMenuEntity> nodes) {
        if (nodes == null || nodes.isEmpty()) return;
        nodes.sort(Comparator
                .comparing((SysMenuEntity m) -> m.orderNum == null ? 0 : m.orderNum)
                .thenComparing(m -> m.menuId == null ? 0L : m.menuId));
        for (SysMenuEntity n : nodes) {
            if (n.children != null && !n.children.isEmpty()) {
                sortTree(n.children);
            }
        }
    }

    private boolean isMenuFrame(SysMenuEntity m) {
        return m.parentId != null && m.parentId == 0L && TYPE_MENU.equals(m.menuType);
    }

    private String routeName(SysMenuEntity m) {
        String name = StringUtils.hasText(m.routeName) ? m.routeName : m.path;
        return capitalize(name);
    }

    private String routerPath(SysMenuEntity m) {
        if (m.parentId != null && m.parentId == 0L && TYPE_DIR.equals(m.menuType)) {
            return "/" + nullToEmpty(m.path);
        }
        if (isMenuFrame(m)) return "/";
        return nullToEmpty(m.path);
    }

    private String component(SysMenuEntity m) {
        if (StringUtils.hasText(m.component)) return m.component;
        if (m.parentId != null && m.parentId == 0L) return LAYOUT;
        if (TYPE_DIR.equals(m.menuType)) return PARENT_VIEW;
        return LAYOUT;
    }

    private static String nullToEmpty(String s) { return s == null ? "" : s; }

    private static String capitalize(String s) {
        if (!StringUtils.hasText(s)) return s;
        return Character.toUpperCase(s.charAt(0)) + (s.length() > 1 ? s.substring(1) : "");
    }
}
