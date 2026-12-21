package com.workbench.common.core;

import com.workbench.common.constant.HttpStatus;

import java.io.Serial;
import java.io.Serializable;

/** 后台统一响应 {code,msg,data}，对齐 personal-work / 若依。 */
public class R<T> implements Serializable {
    @Serial private static final long serialVersionUID = 1L;
    private int code;
    private String msg;
    private T data;

    public static <T> R<T> ok() { return ok(null); }

    public static <T> R<T> ok(T data) {
        R<T> r = new R<>();
        r.code = HttpStatus.SUCCESS;
        r.msg = "操作成功";
        r.data = data;
        return r;
    }

    public static <T> R<T> fail(String msg) { return fail(HttpStatus.ERROR, msg); }

    public static <T> R<T> fail(int code, String msg) {
        R<T> r = new R<>();
        r.code = code;
        r.msg = msg;
        return r;
    }

    public int getCode() { return code; }
    public void setCode(int code) { this.code = code; }
    public String getMsg() { return msg; }
    public void setMsg(String msg) { this.msg = msg; }
    public T getData() { return data; }
    public void setData(T data) { this.data = data; }
}
