package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.MindMapEntity;
import com.workbench.infra.m4.MindMapJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

/** 思维导图（对齐 personal-work /mindmap；map_data 为 mind-elixir JSON）。 */
@RestController
@RequestMapping("/mindmap")
public class MindMapController {

    private final MindMapJpa maps;

    public MindMapController(MindMapJpa maps) {
        this.maps = maps;
    }

    @GetMapping("/list")
    public TableDataInfo<MindMapEntity> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        Page<MindMapEntity> page = maps.search(keyword == null ? "" : keyword.trim(),
                PageRequest.of(Math.max(pageNum, 1) - 1, Math.min(Math.max(pageSize, 1), 100)));
        // 列表不带正文（避免大 JSON 拖慢分页）
        page.getContent().forEach(m -> m.mapData = "{}");
        return TableDataInfo.of(page.getContent(), page.getTotalElements());
    }

    @GetMapping("/{id:\\d+}")
    public R<MindMapEntity> get(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(maps.findById(id).orElseThrow(() -> new ServiceException("导图不存在")));
    }

    @Log(title = "思维导图", businessType = "INSERT")
    @PostMapping
    public R<MindMapEntity> add(@RequestBody MindMapEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null || !org.springframework.util.StringUtils.hasText(body.title)) {
            throw new ServiceException("标题必填");
        }
        if (!org.springframework.util.StringUtils.hasText(body.mapData)) {
            body.mapData = defaultData(body.title);
        }
        if (body.nodeCount == null || body.nodeCount == 0) body.nodeCount = countNodes(body.mapData);
        if (body.sortOrder == null) body.sortOrder = 0;
        body.createTime = Instant.now();
        try { body.createBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        maps.save(body);
        return R.ok(body);
    }

    @Log(title = "思维导图", businessType = "UPDATE")
    @PutMapping
    public R<MindMapEntity> edit(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null || body.get("id") == null) throw new ServiceException("id 必填");
        Long id = Long.valueOf(String.valueOf(body.get("id")));
        MindMapEntity db = maps.findById(id).orElseThrow(() -> new ServiceException("导图不存在"));
        if (body.containsKey("title") && org.springframework.util.StringUtils.hasText(String.valueOf(body.get("title")))) {
            db.title = String.valueOf(body.get("title")).trim();
        }
        if (body.containsKey("summary")) db.summary = body.get("summary") == null ? "" : String.valueOf(body.get("summary"));
        if (body.containsKey("tags")) {
            Object tv = body.get("tags");
            if (tv instanceof java.util.Collection<?> col) {
                java.util.List<String> parts = new java.util.ArrayList<>();
                for (Object o : col) if (o != null) parts.add(String.valueOf(o));
                db.tags = String.join(",", parts);
            } else {
                db.tags = tv == null ? "" : String.valueOf(tv);
            }
        }
        if (body.containsKey("mapData") && org.springframework.util.StringUtils.hasText(String.valueOf(body.get("mapData")))) {
            db.mapData = String.valueOf(body.get("mapData"));
        }
        if (body.containsKey("nodeCount") && body.get("nodeCount") instanceof Number n) db.nodeCount = n.intValue();
        if (body.containsKey("syncRag") && org.springframework.util.StringUtils.hasText(String.valueOf(body.get("syncRag")))) {
            db.syncRag = String.valueOf(body.get("syncRag"));
        }
        if (body.containsKey("sortOrder") && body.get("sortOrder") instanceof Number n) db.sortOrder = n.intValue();
        if (body.containsKey("remark")) db.remark = body.get("remark") == null ? null : String.valueOf(body.get("remark"));
        db.updateTime = Instant.now();
        try { db.updateBy = SecurityUtils.getLoginUser().getUsername(); } catch (Exception ignored) {}
        maps.save(db);
        return R.ok(db);
    }

    @RequestMapping(value = "/autosave", method = {RequestMethod.POST, RequestMethod.PUT})
    public R<MindMapEntity> autosave(@RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        if (body.get("id") != null) return edit(body);
        MindMapEntity addBody = new MindMapEntity();
        if (body.get("title") != null) addBody.title = String.valueOf(body.get("title"));
        if (body.get("summary") != null) addBody.summary = String.valueOf(body.get("summary"));
        if (body.get("tags") != null) addBody.tags = String.valueOf(body.get("tags"));
        if (body.get("mapData") != null) addBody.mapData = String.valueOf(body.get("mapData"));
        if (body.get("nodeCount") instanceof Number n) addBody.nodeCount = n.intValue();
        if (body.get("sortOrder") instanceof Number n) addBody.sortOrder = n.intValue();
        if (body.get("syncRag") != null) addBody.syncRag = String.valueOf(body.get("syncRag"));
        return add(addBody);
    }

    @Log(title = "思维导图同步", businessType = "UPDATE")
    @PostMapping("/{id:\\d+}/resync")
    public R<Void> resync(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        maps.findById(id).orElseThrow(() -> new ServiceException("导图不存在"));
        return R.ok();
    }

    @Log(title = "思维导图", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        for (String s : ids.split(",")) {
            if (!s.isBlank()) maps.deleteById(Long.valueOf(s.trim()));
        }
        return R.ok();
    }

    /** mind-elixir 默认数据：单根节点 + 左右分布 */
    private static String defaultData(String topic) {
        return "{\"nodeData\":{\"id\":\"root-" + System.currentTimeMillis()
                + "\",\"topic\":\"" + topic.replace("\"", "'") + "\",\"children\":[]},\"direction\":2}";
    }

    private static int countNodes(String mapData) {
        if (mapData == null) return 0;
        int count = 0;
        int idx = 0;
        while ((idx = mapData.indexOf("\"topic\"", idx)) >= 0) {
            count++;
            idx += 7;
        }
        return Math.max(count, 1);
    }
}
