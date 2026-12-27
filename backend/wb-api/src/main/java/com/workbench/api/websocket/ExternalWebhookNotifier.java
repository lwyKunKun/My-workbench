package com.workbench.api.websocket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 通用外部 Webhook 推送器（模型上新、GitHub 监控共用）：
 * 按 URL 域名自适应飞书/企微/钉钉/Bark 文本格式，支持钉钉与飞书加签；
 * 日志与返回值不输出完整 URL（Bark 等地址路径含私有推送 key，防泄露）。
 */
@Component
public class ExternalWebhookNotifier {
    private static final Logger log = LoggerFactory.getLogger(ExternalWebhookNotifier.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    /** 发送外部推送；返回 null 表示成功，非 null 为简短错误原因 */
    public String send(String url, String secret, String title, String text) {
        return send(url, secret, title, text, "workbench-model-watch");
    }

    /** 发送外部推送（sourceTag 用于通用 Webhook 的 source 标识） */
    public String send(String url, String secret, String title, String text, String sourceTag) {
        if (!StringUtils.hasText(url)) return "Webhook 地址为空";
        try {
            String targetUrl = url.trim();
            Map<String, Object> body = new LinkedHashMap<>();
            if (targetUrl.contains("oapi.dingtalk.com")) {
                body.put("msgtype", "text");
                body.put("text", Map.of("content", text));
                if (StringUtils.hasText(secret)) {
                    long ts = System.currentTimeMillis();
                    String sign = hmacBase64(secret.getBytes(StandardCharsets.UTF_8),
                            (ts + "\n" + secret).getBytes(StandardCharsets.UTF_8), true);
                    targetUrl += (targetUrl.contains("?") ? "&" : "?") + "timestamp=" + ts + "&sign=" + sign;
                }
            } else if (targetUrl.contains("open.feishu.cn") || targetUrl.contains("open.larksuite.com")) {
                body.put("msg_type", "text");
                body.put("content", Map.of("text", text));
                if (StringUtils.hasText(secret)) {
                    String ts = String.valueOf(System.currentTimeMillis() / 1000);
                    // 飞书加签：以 timestamp + "\n" + secret 作为 HMAC 密钥，对空串做 HmacSHA256 再 Base64
                    String sign = hmacBase64((ts + "\n" + secret).getBytes(StandardCharsets.UTF_8), new byte[0], false);
                    body.put("timestamp", ts);
                    body.put("sign", sign);
                }
            } else if (targetUrl.contains("qyapi.weixin.qq.com")) {
                body.put("msgtype", "text");
                body.put("text", Map.of("content", text));
            } else if (targetUrl.contains("api.day.app")) {
                body.put("title", title);
                body.put("body", text);
            } else {
                body.put("title", title);
                body.put("content", text);
                body.put("text", text);
                body.put("source", StringUtils.hasText(sourceTag) ? sourceTag : "workbench");
            }

            HttpRequest req = HttpRequest.newBuilder(URI.create(targetUrl))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body), StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return "HTTP " + resp.statusCode();
            }
            // 飞书/钉钉/企微业务错误也返回 HTTP 200，需要看 body 里的 errcode/code
            try {
                JsonNode r = JSON.readTree(resp.body());
                if (r.path("errcode").isNumber() && r.path("errcode").asInt() != 0) {
                    return "errcode=" + r.path("errcode").asInt();
                }
                if (r.path("code").isNumber() && r.path("code").asInt() != 0 && r.path("code").asInt() != 200) {
                    return "code=" + r.path("code").asInt();
                }
            } catch (Exception ignored) {
                // 非 JSON 响应且 HTTP 2xx 视为成功
            }
            return null;
        } catch (Exception e) {
            log.warn("外部 Webhook 推送失败：{}", e.getClass().getSimpleName());
            return e.getClass().getSimpleName();
        }
    }

    private static String hmacBase64(byte[] keyBytes, byte[] data, boolean urlEncode) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(keyBytes, "HmacSHA256"));
        String b64 = Base64.getEncoder().encodeToString(mac.doFinal(data));
        return urlEncode ? URLEncoder.encode(b64, StandardCharsets.UTF_8) : b64;
    }
}
