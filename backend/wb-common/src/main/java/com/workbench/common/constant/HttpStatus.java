package com.workbench.common.constant;

/** 业务 HTTP 语义码（响应体 code，HTTP 仍多为 200）。 */
public final class HttpStatus {
    public static final int SUCCESS = 200;
    public static final int BAD_REQUEST = 400;
    public static final int UNAUTHORIZED = 401;
    public static final int FORBIDDEN = 403;
    public static final int ERROR = 500;
    private HttpStatus() {}
}
