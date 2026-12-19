package com.workbench.api.web;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;
import java.util.NoSuchElementException;

/**
 * 全局异常 → HTTP 语义：
 *  NoSuchElementException → 404（资源/文件/目录不存在）
 *  IllegalArgumentException → 400（参数缺失/非法）
 *  SecurityException → 403（为阶段 3 权限门预留）
 */
@RestControllerAdvice
public class ApiExceptionAdvice {

    @ExceptionHandler(NoSuchElementException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public Map<String, String> notFound(NoSuchElementException e) {
        return Map.of("error", e.getMessage() == null ? "not found" : e.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> badRequest(IllegalArgumentException e) {
        return Map.of("error", e.getMessage() == null ? "bad request" : e.getMessage());
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public Map<String, String> forbidden(SecurityException e) {
        return Map.of("error", e.getMessage() == null ? "forbidden" : e.getMessage());
    }

    /** 业务规则拒绝（负载闸、重复回执等）→ 400 带原因，前端可直接展示。 */
    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> businessRule(IllegalStateException e) {
        return Map.of("error", e.getMessage() == null ? "rejected" : e.getMessage());
    }
}
