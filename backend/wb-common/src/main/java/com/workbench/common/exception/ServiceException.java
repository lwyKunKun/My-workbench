package com.workbench.common.exception;

import com.workbench.common.constant.HttpStatus;

/** 业务异常：由全局处理器转成 R.fail。 */
public class ServiceException extends RuntimeException {
    private final int code;

    public ServiceException(String message) {
        this(HttpStatus.ERROR, message);
    }

    public ServiceException(int code, String message) {
        super(message);
        this.code = code;
    }

    public int getCode() { return code; }
}
