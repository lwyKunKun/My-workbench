package com.workbench.api.admin;

import cloud.tianai.captcha.application.ImageCaptchaApplication;
import cloud.tianai.captcha.application.vo.CaptchaResponse;
import cloud.tianai.captcha.application.vo.ImageCaptchaVO;
import cloud.tianai.captcha.common.constant.CaptchaTypeConstant;
import com.workbench.common.core.R;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/** 登录验证码（tianai 文字点选，对齐 personal-work /captchaImage）。 */
@RestController
public class CaptchaController {

    private final ImageCaptchaApplication imageCaptcha;

    public CaptchaController(ImageCaptchaApplication imageCaptcha) {
        this.imageCaptcha = imageCaptcha;
    }

    /** 生成文字点选验证码：背景图 + 提示图 + 验证码 ID（Sa-Token 白名单放行）。 */
    @GetMapping("/captchaImage")
    public R<Map<String, Object>> captchaImage() {
        CaptchaResponse<ImageCaptchaVO> response =
                imageCaptcha.generateCaptcha(CaptchaTypeConstant.WORD_IMAGE_CLICK);
        ImageCaptchaVO captcha = response == null ? null : response.getCaptcha();
        if (captcha == null) {
            return R.fail("验证码生成失败，请稍后重试");
        }
        Map<String, Object> data = new HashMap<>();
        data.put("captchaId", response.getId());
        data.put("type", captcha.getType());
        data.put("backgroundImage", captcha.getBackgroundImage());
        data.put("backgroundImageWidth", captcha.getBackgroundImageWidth());
        data.put("backgroundImageHeight", captcha.getBackgroundImageHeight());
        // 提示图：按点击顺序绘制的待点汉字，前端必须展示
        data.put("templateImage", captcha.getTemplateImage());
        data.put("templateImageWidth", captcha.getTemplateImageWidth());
        data.put("templateImageHeight", captcha.getTemplateImageHeight());
        return R.ok(data);
    }
}
