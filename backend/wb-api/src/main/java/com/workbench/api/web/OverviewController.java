package com.workbench.api.web;

import com.workbench.api.security.Caller;
import com.workbench.api.security.JwtAuthFilter;
import com.workbench.application.overview.OverviewService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 总览（应用首页）。 */
@RestController
public class OverviewController {

    private final OverviewService overview;

    public OverviewController(OverviewService overview) {
        this.overview = overview;
    }

    @GetMapping("/api/overview")
    public Map<String, Object> overview(Authentication auth) {
        Caller c = JwtAuthFilter.callerOf(auth);
        return overview.overview(c.isAdmin() ? null : c.userId());
    }
}
