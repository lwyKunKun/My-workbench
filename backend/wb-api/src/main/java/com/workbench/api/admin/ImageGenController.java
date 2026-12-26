package com.workbench.api.admin;

import com.workbench.common.annotation.Log;
import com.workbench.common.core.R;
import com.workbench.common.core.TableDataInfo;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.m4.ImageTaskEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** AI 绘画（对齐 personal-work /image：工作台生成 + 画廊，任务一图一行）。 */
@RestController
public class ImageGenController {

    private final ImageGenService imageGen;

    public ImageGenController(ImageGenService imageGen) {
        this.imageGen = imageGen;
    }

    /** 工作台模型下拉（image 类型启用模型 + spec） */
    @GetMapping("/image/options")
    public R<List<Map<String, Object>>> options() {
        SecurityUtils.getLoginUser();
        return R.ok(imageGen.imageOptions());
    }

    /** 同步生成：body = {modelId, prompt, size?, count?}；count 1~4，返回任务列表 */
    @Log(title = "AI 绘画", businessType = "INSERT")
    @PostMapping("/image/task/generate")
    public R<List<ImageTaskEntity>> generate(@RequestBody Map<String, Object> body) {
        var user = SecurityUtils.getLoginUser();
        if (body == null) throw new ServiceException("请求体不能为空");
        Long modelId = body.get("modelId") == null ? null
                : Long.valueOf(String.valueOf(body.get("modelId")));
        String prompt = (String) body.get("prompt");
        String size = (String) body.get("size");
        if (body.get("referenceOssKey") != null && !String.valueOf(body.get("referenceOssKey")).isBlank()) {
            throw new ServiceException("当前绘画通道暂不支持参考图生图，请移除参考图后重试");
        }
        Integer count = body.get("count") == null ? 1 : Integer.valueOf(String.valueOf(body.get("count")));
        return R.ok(imageGen.generate(modelId, prompt, size, count, user.getUsername()));
    }

    @GetMapping("/image/task/list")
    public TableDataInfo<Map<String, Object>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String batchNo,
            @RequestParam(required = false) String prompt,
            @RequestParam(defaultValue = "1") int pageNum,
            @RequestParam(defaultValue = "12") int pageSize) {
        var user = SecurityUtils.getLoginUser();
        return imageGen.page(user.getUserId(), status, batchNo, prompt, pageNum, pageSize);
    }

    @Log(title = "AI 绘画", businessType = "DELETE")
    @DeleteMapping("/image/task/{ids}")
    public R<Void> remove(@PathVariable String ids) {
        SecurityUtils.getLoginUser();
        imageGen.delete(Arrays.stream(ids.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(Long::valueOf).toArray(Long[]::new));
        return R.ok();
    }
}
