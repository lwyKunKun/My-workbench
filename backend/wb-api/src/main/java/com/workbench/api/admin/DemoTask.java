package com.workbench.api.admin;

import org.springframework.stereotype.Component;

import java.time.Instant;

/** 内置可调用任务示例（invoke_target = demoTask.ping）。 */
@Component("demoTask")
public class DemoTask {
    public String ping() {
        return "pong @ " + Instant.now();
    }
}
