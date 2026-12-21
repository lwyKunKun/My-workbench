package com.workbench.common.annotation;

import java.lang.annotation.*;

/** 操作日志标记（写入 sys_oper_log）。 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface Log {
    String title() default "";
    /** INSERT / UPDATE / DELETE / OTHER / QUERY */
    String businessType() default "OTHER";
}
