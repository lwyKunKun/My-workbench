package com.workbench.api.admin;

import cn.dev33.satoken.exception.NotLoginException;
import com.workbench.common.constant.HttpStatus;
import com.workbench.common.core.R;
import com.workbench.common.exception.ServiceException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
public class GlobalAdminExceptionHandler {

    @ExceptionHandler(ServiceException.class)
    public R<Void> handleService(ServiceException e) {
        return R.fail(e.getCode(), e.getMessage());
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public R<Void> handleMaxUpload(MaxUploadSizeExceededException e) {
        return R.fail(413, "文件超过大小限制（当前单文件最大 50MB）");
    }

    @ExceptionHandler(NotLoginException.class)
    public R<Void> handleNotLogin(NotLoginException e) {
        return R.fail(HttpStatus.UNAUTHORIZED, "请先登录");
    }
}
