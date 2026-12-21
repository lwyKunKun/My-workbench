package com.workbench.common.core;

import com.workbench.common.constant.HttpStatus;

import java.io.Serial;
import java.io.Serializable;
import java.util.List;

/** 分页表响应 {total,rows,code,msg}。 */
public class TableDataInfo<T> implements Serializable {
    @Serial private static final long serialVersionUID = 1L;
    private long total;
    private List<T> rows;
    private int code = HttpStatus.SUCCESS;
    private String msg = "查询成功";

    public static <T> TableDataInfo<T> of(List<T> rows, long total) {
        TableDataInfo<T> t = new TableDataInfo<>();
        t.rows = rows;
        t.total = total;
        return t;
    }

    public long getTotal() { return total; }
    public void setTotal(long total) { this.total = total; }
    public List<T> getRows() { return rows; }
    public void setRows(List<T> rows) { this.rows = rows; }
    public int getCode() { return code; }
    public void setCode(int code) { this.code = code; }
    public String getMsg() { return msg; }
    public void setMsg(String msg) { this.msg = msg; }
}
