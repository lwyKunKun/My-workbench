package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 图谱规划多轮澄清（对齐 personal-work /graph-plan）。 */
@RestController
@RequestMapping("/graph-plan")
public class GraphPlanController {

    private final GraphPlanService plans;

    public GraphPlanController(GraphPlanService plans) {
        this.plans = plans;
    }

    @GetMapping("/sessions")
    public R<List<Map<String, Object>>> sessions() {
        SecurityUtils.getLoginUser();
        return R.ok(plans.listSessions());
    }

    @GetMapping("/sessions/{id:\\d+}")
    public R<Map<String, Object>> session(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(plans.getSession(id));
    }

    @Log(title = "图谱规划", businessType = "INSERT")
    @PostMapping("/sessions")
    public R<Map<String, Object>> create(@RequestBody Map<String, String> body) {
        SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        return R.ok(plans.createSession(body.get("goal")));
    }

    /** 提交某轮答案：body = {round, answers:[{questionKey, selectedOptions, customText}]} */
    @Log(title = "图谱规划", businessType = "UPDATE")
    @PostMapping("/sessions/{id}/answers")
    public R<Map<String, Object>> answers(@PathVariable Long id,
                                          @RequestBody GraphPlanService.AnswerRequest req) {
        SecurityUtils.getLoginUser();
        if (req == null) throw new ServiceException("请求体不能为空");
        return R.ok(plans.submitAnswers(id, req.round(), req.answers()));
    }

    /** 把 READY 草案写入知识图谱 */
    @Log(title = "图谱规划", businessType = "UPDATE")
    @PostMapping("/sessions/{id}/generate")
    public R<Map<String, Object>> generate(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(plans.generateGraph(id));
    }
}
