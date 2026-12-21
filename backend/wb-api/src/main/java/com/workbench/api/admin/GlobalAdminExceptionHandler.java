package com.workbench.api.admin;

import cn.dev33.satoken.exception.NotLoginException;
import com.workbench.common.constant.HttpStatus;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalAdminExceptionHandler {

    @ExceptionHandler(ServiceException.class)
    public R<Void> handleService(ServiceException e) {
        return R.fail(e.getCode(), e.getMessage());
    }

    @ExceptionHandler(NotLoginException.class)
    public R<Void> handleNotLogin(NotLoginException e) {
        return R.fail(HttpStatus.UNAUTHORIZED, "请先登录");
    }
}
