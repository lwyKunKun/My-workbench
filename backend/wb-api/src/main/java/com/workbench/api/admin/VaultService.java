package com.workbench.api.admin;

import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.VaultAccountEntity;
import com.workbench.infra.m4.VaultAccountJpa;
import com.workbench.infra.m4.VaultItemEntity;
import com.workbench.infra.m4.VaultItemJpa;
import com.workbench.infra.m4.VaultMetaEntity;
import com.workbench.infra.m4.VaultMetaJpa;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 密码箱（零知识，移植 personal-work vault）：
 * 服务端只存盐与密文，主密码与派生密钥永不离开前端。
 */
@Service
public class VaultService {

    private final VaultMetaJpa metas;
    private final VaultItemJpa items;
    private final VaultAccountJpa accounts;

    public VaultService(VaultMetaJpa metas, VaultItemJpa items, VaultAccountJpa accounts) {
        this.metas = metas;
        this.items = items;
        this.accounts = accounts;
    }

    // ---------- meta ----------

    public Map<String, Object> getMeta() {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        var meta = metas.findByUserId(userId).orElse(null);
        // 未初始化返回 null（前端以 data==null 判定走「首次设置主密码」流程；空 Map 会被误判为已初始化锁定态）
        if (meta == null) return null;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kdfSalt", meta.kdfSalt);
        m.put("verifyCipher", meta.verifyCipher);
        m.put("verifyNonce", meta.verifyNonce);
        return m;
    }

    /** 初始化：仅首次可写；重复初始化需确认覆盖（前端负责二次确认语义，这里直接覆盖） */
    @Transactional
    public void initMeta(String kdfSalt, String verifyCipher, String verifyNonce) {
        if (!StringUtils.hasText(kdfSalt) || !StringUtils.hasText(verifyCipher)
                || !StringUtils.hasText(verifyNonce)) {
            throw new ServiceException("盐与校验密文必填");
        }
        Long userId = SecurityUtils.getLoginUser().getUserId();
        VaultMetaEntity meta = metas.findByUserId(userId).orElseGet(() -> {
            VaultMetaEntity m = new VaultMetaEntity();
            m.userId = userId;
            m.createTime = Instant.now();
            try { m.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
            return m;
        });
        meta.kdfSalt = kdfSalt;
        meta.verifyCipher = verifyCipher;
        meta.verifyNonce = verifyNonce;
        meta.updateTime = Instant.now();
        metas.save(meta);
    }

    // ---------- 凭证分组 + 明细 ----------

    /** 全量列表：分组 + 明细密文（按登录人过滤） */
    public List<Map<String, Object>> listItems() {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        List<Map<String, Object>> out = new ArrayList<>();
        for (VaultItemEntity item : items.findByUserIdOrderBySortOrderAscIdAsc(userId)) {
            out.add(toVo(item, accounts.findByItemIdOrderBySortOrderAscIdAsc(item.id)));
        }
        return out;
    }

    @Transactional
    public void saveItem(VaultItemPayload payload) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        if (!StringUtils.hasText(payload.title())) throw new ServiceException("标题必填");

        VaultItemEntity item;
        if (payload.id() != null) {
            item = requireOwnedItem(payload.id(), userId);
            if (StringUtils.hasText(payload.title())) item.title = payload.title.trim();
        } else {
            item = new VaultItemEntity();
            item.userId = userId;
            item.title = payload.title().trim();
            item.createTime = Instant.now();
            try { item.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        }
        item.url = payload.url() == null ? "" : payload.url().trim();
        item.tags = payload.tags() == null ? "" : payload.tags();
        if (payload.sortOrder() != null) item.sortOrder = payload.sortOrder();
        item.remark = payload.remark();
        item.updateTime = Instant.now();
        items.save(item);

        // 明细全量同步：有 id 更新 / 无 id 新增 / 缺失 id 删除
        Set<Long> kept = new HashSet<>();
        int sort = 0;
        if (payload.accounts() != null) {
            for (var a : payload.accounts()) {
                VaultAccountEntity acc = a.id() != null
                        ? accounts.findById(a.id()).orElse(null)
                        : null;
                if (acc != null && !acc.itemId.equals(item.id)) acc = null; // 防跨分组挪用
                if (acc == null) {
                    acc = new VaultAccountEntity();
                    acc.itemId = item.id;
                    acc.createTime = Instant.now();
                    try { acc.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
                }
                acc.entryType = StringUtils.hasText(a.entryType()) ? a.entryType() : "PASSWORD";
                acc.roleLabel = a.roleLabel() == null ? "" : a.roleLabel();
                acc.encryptedUsername = a.encryptedUsername();
                if (!StringUtils.hasText(a.encryptedSecret())) {
                    throw new ServiceException("密文字段缺失（前端加密未生效）");
                }
                acc.encryptedSecret = a.encryptedSecret();
                acc.encryptedNote = a.encryptedNote();
                acc.nonce = a.nonce();
                if (a.sortOrder() != null) acc.sortOrder = a.sortOrder();
                else acc.sortOrder = sort;
                acc.updateTime = Instant.now();
                accounts.save(acc);
                kept.add(acc.id);
                sort++;
            }
        }
        // 删除缺失 id 的明细
        for (VaultAccountEntity old : accounts.findByItemIdOrderBySortOrderAscIdAsc(item.id)) {
            if (!kept.contains(old.id)) accounts.delete(old);
        }
    }

    @Transactional
    public void deleteItems(List<Long> ids) {
        Long userId = SecurityUtils.getLoginUser().getUserId();
        for (Long id : ids) {
            VaultItemEntity item = requireOwnedItem(id, userId);
            accounts.deleteByItemId(item.id);
            items.delete(item);
        }
    }

    private VaultItemEntity requireOwnedItem(Long id, Long userId) {
        VaultItemEntity item = items.findById(id).orElseThrow(() -> new ServiceException("凭证不存在"));
        if (!item.userId.equals(userId)) throw new ServiceException("无权操作该凭证");
        return item;
    }

    private Map<String, Object> toVo(VaultItemEntity item, List<VaultAccountEntity> accs) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", item.id);
        m.put("title", item.title);
        m.put("url", item.url);
        m.put("tags", item.tags);
        m.put("sortOrder", item.sortOrder);
        m.put("remark", item.remark);
        List<Map<String, Object>> list = new ArrayList<>();
        for (var a : accs) {
            Map<String, Object> am = new LinkedHashMap<>();
            am.put("id", a.id);
            am.put("entryType", a.entryType);
            am.put("roleLabel", a.roleLabel);
            am.put("encryptedUsername", a.encryptedUsername);
            am.put("encryptedSecret", a.encryptedSecret);
            am.put("encryptedNote", a.encryptedNote);
            am.put("nonce", a.nonce);
            am.put("sortOrder", a.sortOrder);
            list.add(am);
        }
        m.put("accounts", list);
        return m;
    }

    /** 前端提交结构 */
    public record VaultItemPayload(Long id, String title, String url, String tags, Integer sortOrder,
                                   String remark, List<AccountPayload> accounts) {
        public record AccountPayload(Long id, String entryType, String roleLabel,
                                     String encryptedUsername, String encryptedSecret,
                                     String encryptedNote, String nonce, Integer sortOrder) {}
    }
}
