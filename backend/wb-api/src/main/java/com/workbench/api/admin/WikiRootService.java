package com.workbench.api.admin;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.kb.KbSpaceEntity;
import com.workbench.infra.kb.KbSpaceJpa;
import com.workbench.infra.kb.WikiRootEntity;
import com.workbench.infra.kb.WikiRootJpa;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 多 Wiki 根解析：code → 磁盘路径 + 对应 kb_space。
 * 兼容：库中无记录时回落 workbench.wiki-root / 默认个人路径。
 */
@Service
public class WikiRootService {

    public static final String FALLBACK_CODE = "personal";
    public static final String FALLBACK_NAME = "个人 Wiki";
    public static final String FALLBACK_PATH = "~/Documents/Obsidian Vault/03-LLM-wiki";

    private final WikiRootJpa roots;
    private final KbSpaceJpa spaces;
    private final String envWikiRoot;

    public WikiRootService(WikiRootJpa roots, KbSpaceJpa spaces,
                           @Value("${workbench.wiki-root:}") String envWikiRoot) {
        this.roots = roots;
        this.spaces = spaces;
        this.envWikiRoot = envWikiRoot == null ? "" : envWikiRoot.trim();
    }

    /** 启用中的根列表（前端选择器） */
    public List<Map<String, Object>> listEnabled() {
        ensureSeeded();
        List<WikiRootEntity> list = roots.findByEnabledOrderBySortOrderAscIdAsc("0");
        if (list.isEmpty()) list = List.of(fallbackEntity());
        List<Map<String, Object>> out = new ArrayList<>();
        for (WikiRootEntity r : list) out.add(toVo(r));
        return out;
    }

    public List<Map<String, Object>> listAll() {
        ensureSeeded();
        List<Map<String, Object>> out = new ArrayList<>();
        for (WikiRootEntity r : roots.findAllByOrderBySortOrderAscIdAsc()) out.add(toVo(r));
        return out;
    }

    /** 解析根：code 空则默认根 */
    public WikiRootEntity require(String code) {
        ensureSeeded();
        if (!StringUtils.hasText(code)) {
            return defaultRoot();
        }
        String c = code.trim();
        return roots.findByCode(c).orElseThrow(() -> new ServiceException("Wiki 根不存在：" + c));
    }

    public WikiRootEntity defaultRoot() {
        ensureSeeded();
        return roots.findFirstByIsDefaultTrueAndEnabled("0")
                .or(() -> roots.findByEnabledOrderBySortOrderAscIdAsc("0").stream().findFirst())
                .orElseGet(this::fallbackEntity);
    }

    public Path requirePath(WikiRootEntity root) {
        Path p = resolvePath(root.rootPath);
        if (!Files.isDirectory(p)) {
            throw new ServiceException("Wiki 根目录不存在：" + p + "（code=" + root.code + "）");
        }
        return p;
    }

    public Path resolvePath(String configured) {
        String pr = configured == null ? "" : configured.trim();
        if (pr.isBlank()) pr = StringUtils.hasText(envWikiRoot) ? envWikiRoot : FALLBACK_PATH;
        if (pr.startsWith("~")) {
            // 容器内 user.home 常为 /root；优先 HOST_HOME / WORKBENCH_HOST_HOME（compose 注入宿主机 $HOME）
            String hostHome = System.getenv("HOST_HOME");
            if (!StringUtils.hasText(hostHome)) hostHome = System.getenv("WORKBENCH_HOST_HOME");
            if (!StringUtils.hasText(hostHome)) hostHome = System.getProperty("user.home");
            pr = hostHome + pr.substring(1);
        }
        return Path.of(pr).normalize();
    }

    /** 确保对应检索空间存在并返回 id */
    @Transactional
    public Long ensureSpace(WikiRootEntity root, String createBy) {
        String spaceName = StringUtils.hasText(root.spaceName) ? root.spaceName.trim() : root.name;
        for (KbSpaceEntity s : spaces.findAllByOrderByIdAsc()) {
            if (spaceName.equals(s.name)) {
                if (!"0".equals(s.status)) {
                    throw new ServiceException("空间「" + spaceName + "」已停用，请先在知识库启用");
                }
                return s.id;
            }
        }
        KbSpaceEntity s = new KbSpaceEntity();
        s.name = spaceName;
        s.description = "Wiki 根「" + root.name + "」(" + root.code + ") 编译产物检索索引";
        s.status = "0";
        s.createBy = createBy;
        s.createTime = Instant.now();
        return spaces.save(s).id;
    }

    @Transactional
    public WikiRootEntity save(WikiRootEntity body, boolean creating) {
        if (body == null) throw new ServiceException("请求体不能为空");
        if (!StringUtils.hasText(body.code) || !body.code.matches("[a-z][a-z0-9_-]{1,31}")) {
            throw new ServiceException("code 须为 2-32 位小写字母开头(字母/数字/_/-)");
        }
        if (!StringUtils.hasText(body.name)) throw new ServiceException("名称必填");
        if (!StringUtils.hasText(body.rootPath)) throw new ServiceException("根路径必填");
        if (!StringUtils.hasText(body.spaceName)) body.spaceName = body.name.trim();
        body.code = body.code.trim();
        body.name = body.name.trim();
        body.rootPath = body.rootPath.trim();
        body.spaceName = body.spaceName.trim();
        if (body.sortOrder == null) body.sortOrder = 0;
        if (!StringUtils.hasText(body.enabled)) body.enabled = "0";
        if (body.isDefault == null) body.isDefault = false;

        if (creating) {
            if (roots.existsByCode(body.code)) throw new ServiceException("code 已存在：" + body.code);
            body.createTime = Instant.now();
            try { body.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        } else {
            if (body.id == null) throw new ServiceException("id 必填");
            WikiRootEntity db = roots.findById(body.id).orElseThrow(() -> new ServiceException("Wiki 根不存在"));
            if (!db.code.equals(body.code) && roots.existsByCode(body.code)) {
                throw new ServiceException("code 已存在：" + body.code);
            }
            body.createBy = db.createBy;
            body.createTime = db.createTime;
            body.updateTime = Instant.now();
            try { body.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        }
        WikiRootEntity saved = roots.save(body);
        if (Boolean.TRUE.equals(saved.isDefault)) {
            clearOtherDefaults(saved.id);
        } else if (roots.findFirstByIsDefaultTrueAndEnabled("0").isEmpty()) {
            // 保证至少有一个默认
            saved.isDefault = true;
            roots.save(saved);
        }
        return saved;
    }

    @Transactional
    public void delete(Long id) {
        WikiRootEntity r = roots.findById(id).orElseThrow(() -> new ServiceException("Wiki 根不存在"));
        long enabled = roots.findByEnabledOrderBySortOrderAscIdAsc("0").size();
        if (enabled <= 1 && "0".equals(r.enabled)) {
            throw new ServiceException("至少保留一个启用的 Wiki 根");
        }
        roots.delete(r);
        if (Boolean.TRUE.equals(r.isDefault)) {
            roots.findByEnabledOrderBySortOrderAscIdAsc("0").stream().findFirst().ifPresent(x -> {
                x.isDefault = true;
                roots.save(x);
            });
        }
    }

    private void clearOtherDefaults(Long keepId) {
        for (WikiRootEntity r : roots.findAll()) {
            if (!r.id.equals(keepId) && Boolean.TRUE.equals(r.isDefault)) {
                r.isDefault = false;
                roots.save(r);
            }
        }
    }

    /** 首次调用时若表空则种子 + 用 env 路径覆盖 personal */
    private void ensureSeeded() {
        if (roots.count() > 0) {
            // personal 路径若仍是占位且 env 有值，对齐 env
            roots.findByCode(FALLBACK_CODE).ifPresent(r -> {
                if (StringUtils.hasText(envWikiRoot)
                        && (r.rootPath == null || r.rootPath.contains("03-LLM-wiki"))
                        && !envWikiRoot.equals(r.rootPath)) {
                    // 仅当 env 明确配置时同步一次路径（不强制改用户自定义）
                    if (r.rootPath != null && r.rootPath.contains("Obsidian Vault/03-LLM-wiki")
                            && !envWikiRoot.equals(expandHome(r.rootPath))) {
                        r.rootPath = envWikiRoot.startsWith("/") || envWikiRoot.startsWith("~")
                                ? envWikiRoot : r.rootPath;
                        // 若 env 是绝对路径，直接用
                        if (envWikiRoot.startsWith("/") || envWikiRoot.startsWith("~")) {
                            r.rootPath = envWikiRoot;
                            roots.save(r);
                        }
                    }
                }
            });
            return;
        }
        WikiRootEntity r = fallbackEntity();
        if (StringUtils.hasText(envWikiRoot)) r.rootPath = envWikiRoot;
        r.createTime = Instant.now();
        r.createBy = "system";
        roots.save(r);
    }

    private WikiRootEntity fallbackEntity() {
        WikiRootEntity r = new WikiRootEntity();
        r.code = FALLBACK_CODE;
        r.name = FALLBACK_NAME;
        r.rootPath = StringUtils.hasText(envWikiRoot) ? envWikiRoot : FALLBACK_PATH;
        r.spaceName = FALLBACK_NAME;
        r.sortOrder = 0;
        r.enabled = "0";
        r.isDefault = true;
        return r;
    }

    private static String expandHome(String p) {
        if (p != null && p.startsWith("~")) return System.getProperty("user.home") + p.substring(1);
        return p;
    }

    public Map<String, Object> toVo(WikiRootEntity r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.id);
        m.put("code", r.code);
        m.put("name", r.name);
        m.put("rootPath", r.rootPath);
        m.put("spaceName", r.spaceName);
        m.put("sortOrder", r.sortOrder);
        m.put("enabled", r.enabled);
        m.put("isDefault", Boolean.TRUE.equals(r.isDefault));
        m.put("remark", r.remark);
        Path resolved = null;
        try {
            resolved = resolvePath(r.rootPath);
            m.put("resolvedPath", resolved.toString());
            m.put("pathExists", Files.isDirectory(resolved));
        } catch (Exception e) {
            m.put("resolvedPath", r.rootPath);
            m.put("pathExists", false);
        }
        // 关联空间 id（若已创建）
        Long spaceId = null;
        for (KbSpaceEntity s : spaces.findAllByOrderByIdAsc()) {
            if (r.spaceName != null && r.spaceName.equals(s.name)) {
                spaceId = s.id;
                break;
            }
        }
        m.put("spaceId", spaceId);
        return m;
    }
}
