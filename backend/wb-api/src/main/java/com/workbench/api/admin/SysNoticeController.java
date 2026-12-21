package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.api.websocket.NoticePushService;
import com.workbench.infra.sys.SysNoticeEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/system/notice")
public class SysNoticeController {
    private final NoticeService notices;
    private final NoticePushService noticePush;

    public SysNoticeController(NoticeService notices, NoticePushService noticePush) {
        this.notices = notices;
        this.noticePush = noticePush;
    }

    @GetMapping("/list")
    public TableDataInfo<Map<String, Object>> list(
            @RequestParam(required = false) String noticeTitle,
            @RequestParam(required = false) String noticeType,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "10") int pageSize) {
        SecurityUtils.getLoginUser();
        return notices.page(noticeTitle, noticeType, status, pageNum, pageSize);
    }

    @GetMapping("/{id}")
    public R<Map<String, Object>> get(@PathVariable Long id) {
        SecurityUtils.getLoginUser();
        return R.ok(notices.detail(id));
    }

    @Log(title = "通知公告", businessType = "INSERT")
    @PostMapping
    public R<Void> add(@RequestBody SysNoticeEntity body) {
        SecurityUtils.getLoginUser();
        notices.add(body);
        // 新增公告即广播给在线用户（对齐 personal-work NoticeController）
        noticePush.broadcastNotice(body.noticeTitle, body.noticeType, body.noticeContent);
        return R.ok();
    }

    @Log(title = "通知公告", businessType = "UPDATE")
    @PutMapping
    public R<Void> edit(@RequestBody SysNoticeEntity body) {
        SecurityUtils.getLoginUser();
        notices.update(body);
        noticePush.broadcastNotice(body.noticeTitle, body.noticeType, body.noticeContent);
        return R.ok();
    }

    @Log(title = "通知公告", businessType = "DELETE")
    @DeleteMapping("/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        Long[] arr = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Long::valueOf).toArray(Long[]::new);
        notices.delete(arr);
        return R.ok();
    }
}
