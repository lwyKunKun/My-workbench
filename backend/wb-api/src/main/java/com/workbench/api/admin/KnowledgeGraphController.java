package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.KnowledgeGraphEntity;
import com.workbench.infra.m4.KnowledgeNodeEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 知识图谱（对齐 personal-work /graphs；graph_plan 一期单轮 AI 生成）。 */
@RestController
public class KnowledgeGraphController {

    private final KnowledgeGraphService graphs;

    public KnowledgeGraphController(KnowledgeGraphService graphs) {
        this.graphs = graphs;
    }

    @GetMapping("/graphs")
    public R<List<Map<String, Object>>> list() {
        SecurityUtils.getLoginUser();
        return R.ok(graphs.list());
    }

    /** 图详情 + 节点树 */
    @GetMapping("/graphs/{graphId:\\d+}")
    public R<Map<String, Object>> detail(@PathVariable Long graphId) {
        SecurityUtils.getLoginUser();
        return R.ok(graphs.detail(graphId));
    }

    @Log(title = "知识图谱", businessType = "INSERT")
    @PostMapping("/graphs")
    public R<KnowledgeGraphEntity> add(@RequestBody KnowledgeGraphEntity body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(graphs.add(body));
    }

    @Log(title = "知识图谱", businessType = "UPDATE")
    @PutMapping("/graphs/{graphId:\\d+}")
    public R<Void> edit(@PathVariable Long graphId, @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        graphs.update(graphId, body);
        return R.ok();
    }

    @Log(title = "知识图谱", businessType = "DELETE")
    @DeleteMapping("/graphs/{graphId:\\d+}")
    public R<Void> remove(@PathVariable Long graphId) {
        SecurityUtils.getLoginUser();
        graphs.delete(graphId);
        return R.ok();
    }

    @Log(title = "图谱节点", businessType = "INSERT")
    @PostMapping("/graphs/{graphId:\\d+}/nodes")
    public R<Map<String, Object>> addNode(@PathVariable Long graphId,
                                          @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(graphs.addNode(graphId, body));
    }

    @Log(title = "图谱节点", businessType = "UPDATE")
    @PutMapping("/graphs/{graphId:\\d+}/nodes/{nodeId:\\d+}")
    public R<Map<String, Object>> editNode(@PathVariable Long graphId, @PathVariable Long nodeId,
                                           @RequestBody Map<String, Object> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(graphs.updateNode(graphId, nodeId, body));
    }

    @Log(title = "图谱节点", businessType = "DELETE")
    @DeleteMapping("/graphs/{graphId:\\d+}/nodes/{nodeId:\\d+}")
    public R<Void> removeNode(@PathVariable Long graphId, @PathVariable Long nodeId) {
        SecurityUtils.getLoginUser();
        graphs.deleteNode(graphId, nodeId);
        return R.ok();
    }

    /** AI 生成图谱草案：body = {topic?, requirement?}（graph_plan 绑定模型） */
    @Log(title = "图谱规划", businessType = "UPDATE")
    @PostMapping("/graphs/{graphId}/plan")
    public R<KnowledgeGraphEntity> generate(@PathVariable Long graphId,
                                            @RequestBody(required = false) Map<String, String> body) {
        SecurityUtils.getLoginUser();
        return R.ok(graphs.generatePlan(graphId,
                body == null ? null : body.get("topic"),
                body == null ? null : body.get("requirement")));
    }
}
