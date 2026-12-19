package com.workbench.api.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 根路径显式转发到 SPA 入口。
 * 「/」会被 Spring 的欢迎页机制优先接走（静态位置里没有 index.html 时返回 404，
 * 到不了自定义 resource handler），forward 是唯一稳定落到 index.html 的方式。
 */
@Controller
public class RootController {

    @GetMapping("/")
    public String root() {
        return "forward:/index.html";
    }
}
