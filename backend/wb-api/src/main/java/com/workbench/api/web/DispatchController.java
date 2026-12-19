package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.actlog.ActLogService;
import com.workbench.application.dispatch.DispatchService;
import com.workbench.domain.dispatch.DispatchOrder;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** 派单 API：列表 / 新建 / 回执（角色间协作语义，v1 全员可见）。 */
@RestController
public class DispatchController {

    private final DispatchService dispatch;
    private final ActLogService actLogs;

    public DispatchController(DispatchService dispatch, ActLogService actLogs) {
        this.dispatch = dispatch;
        this.actLogs = actLogs;
    }

    @GetMapping("/api/dispatch")
    public List<DispatchOrder> list(@RequestParam(required = false) String scene,
                                    @RequestParam(defaultValue = "50") int limit) {
        return dispatch.list(scene, limit);
    }

    @PostMapping("/api/dispatch")
    public DispatchOrder create(@RequestBody Map<String, String> body, Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        DispatchOrder order = dispatch.create(
                body.getOrDefault("fromScene", "command"),
                body.getOrDefault("toScene", ""),
                body.getOrDefault("topic", ""),
                body.getOrDefault("body", ""),
                body.get("kind"));
        actLogs.record(order.fromScene(), c.userId(), "user", "派单", order.hash() + " → " + order.toScene());
        return order;
    }

    @PostMapping("/api/dispatch/{hash}/ack")
    public DispatchOrder ack(@PathVariable String hash, @RequestBody Map<String, String> body,
                             Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        DispatchOrder order = dispatch.ack(hash,
                body.getOrDefault("conclusion", ""), body.get("path"));
        actLogs.record(order.toScene(), c.userId(), "user", "派单回执", hash);
        return order;
    }
}
