package com.workbench.api.stock;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * 股票数据源极简 HTTP 工具：JDK HttpClient + 可指定字符集（腾讯/同花顺为 GBK）。
 * 超时逐请求传入；失败统一抛 RuntimeException（由调用方按单源失败语义兜底）。
 */
public final class SimpleHttp {

    private SimpleHttp() {}

    public static final ObjectMapper OM = new ObjectMapper();

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            // 同花顺等源存在 https→http 降级 301，NORMAL 不跟随降级跳转，必须 ALWAYS
            .followRedirects(HttpClient.Redirect.ALWAYS)
            .build();

    public static final String UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36";

    /** GET 返回字符串（可指定字符集），默认带浏览器 UA。 */
    public static String get(String url, Map<String, String> headers, Charset charset, Duration timeout) {
        return decode(send("GET", url, headers, null, timeout).body(),
                charset == null ? StandardCharsets.UTF_8 : charset);
    }

    /** GET 原始字节（如 UTF-8/replace 解码的页面）。 */
    public static byte[] getBytes(String url, Map<String, String> headers, Duration timeout) {
        return send("GET", url, headers, null, timeout).body();
    }

    public static JsonNode getJson(String url, Map<String, String> headers, Duration timeout) {
        try {
            return OM.readTree(get(url, headers, StandardCharsets.UTF_8, timeout));
        } catch (IOException e) {
            throw new RuntimeException("JSON 解析失败: " + e.getMessage(), e);
        }
    }

    /** POST（默认 form-urlencoded 或 json，按 headers 的 Content-Type 决定 body 序列化）。 */
    public static byte[] postBytes(String url, Map<String, String> params, Map<String, String> headers, Duration timeout) {
        String contentType = headerValue(headers, "Content-Type");
        byte[] body;
        if (contentType != null && contentType.toLowerCase().contains("application/json")) {
            try {
                body = OM.writeValueAsBytes(params == null ? Map.of() : params);
            } catch (Exception e) {
                throw new RuntimeException("JSON 序列化失败: " + e.getMessage(), e);
            }
        } else {
            body = formEncode(params).getBytes(StandardCharsets.UTF_8);
            // JDK HttpClient 不会自动带 form Content-Type，服务端缺该头会把表单当原始 body 返回 HTML
            if (headerValue(headers, "Content-Type") == null) {
                Map<String, String> h = new java.util.LinkedHashMap<>();
                if (headers != null) {
                    h.putAll(headers);
                }
                h.put("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
                headers = h;
            }
        }
        return send("POST", url, headers, HttpRequest.BodyPublishers.ofByteArray(body), timeout).body();
    }

    public static JsonNode postJson(String url, Map<String, String> formParams, Map<String, String> extraHeaders, Duration timeout) {
        try {
            byte[] bytes = postBytes(url, formParams, extraHeaders, timeout);
            return OM.readTree(decode(bytes, StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new RuntimeException("JSON 解析失败: " + e.getMessage(), e);
        }
    }

    /** POST JSON 对象体（支持嵌套字段），返回 JsonNode。 */
    public static JsonNode postJsonBody(String url, Map<String, Object> body, Map<String, String> extraHeaders, Duration timeout) {
        try {
            byte[] payload = OM.writeValueAsBytes(body);
            Map<String, String> headers = new java.util.LinkedHashMap<>();
            headers.put("Content-Type", "application/json");
            if (extraHeaders != null) {
                headers.putAll(extraHeaders);
            }
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url))
                    .timeout(timeout)
                    .header("User-Agent", UA)
                    .header("Content-Type", "application/json");
            if (extraHeaders != null) {
                extraHeaders.forEach((k, v) -> {
                    if (!k.equalsIgnoreCase("Content-Type")) {
                        builder.header(k, v);
                    }
                });
            }
            HttpRequest req = builder.POST(HttpRequest.BodyPublishers.ofByteArray(payload)).build();
            HttpResponse<byte[]> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (resp.statusCode() / 100 != 2) {
                throw new RuntimeException("HTTP " + resp.statusCode());
            }
            return OM.readTree(decode(resp.body(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new RuntimeException("JSON 处理失败: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("请求被中断", e);
        }
    }

    private static HttpResponse<byte[]> send(String method, String url, Map<String, String> headers,
                                              HttpRequest.BodyPublisher bodyPublisher, Duration timeout) {
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url)).timeout(timeout);
            builder.header("User-Agent", UA);
            if (headers != null) {
                headers.forEach((k, v) -> {
                    if (!k.equalsIgnoreCase("User-Agent")) {
                        builder.header(k, v);
                    }
                });
            }
            if ("POST".equals(method)) {
                builder.POST(bodyPublisher != null ? bodyPublisher : HttpRequest.BodyPublishers.noBody());
            } else {
                builder.GET();
            }
            HttpResponse<byte[]> resp = HTTP.send(builder.build(), HttpResponse.BodyHandlers.ofByteArray());
            if (resp.statusCode() / 100 != 2) {
                throw new RuntimeException("HTTP " + resp.statusCode());
            }
            return resp;
        } catch (IOException e) {
            throw new RuntimeException(e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("请求被中断", e);
        }
    }

    private static String decode(byte[] bytes, Charset charset) {
        return new String(bytes, charset);
    }

    private static String formEncode(Map<String, String> params) {
        if (params == null || params.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        params.forEach((k, v) -> {
            if (sb.length() > 0) {
                sb.append('&');
            }
            sb.append(URLEncoder.encode(k, StandardCharsets.UTF_8))
                    .append('=')
                    .append(URLEncoder.encode(v == null ? "" : v, StandardCharsets.UTF_8));
        });
        return sb.toString();
    }

    private static String headerValue(Map<String, String> headers, String name) {
        if (headers == null) {
            return null;
        }
        for (Map.Entry<String, String> en : headers.entrySet()) {
            if (en.getKey().equalsIgnoreCase(name)) {
                return en.getValue();
            }
        }
        return null;
    }

    /** 拼接查询串（UTF-8 编码）。 */
    public static String withQuery(String url, Map<String, String> params) {
        if (params == null || params.isEmpty()) {
            return url;
        }
        StringBuilder sb = new StringBuilder(url).append(url.contains("?") ? "&" : "?");
        params.forEach((k, v) -> sb.append(URLEncoder.encode(k, StandardCharsets.UTF_8))
                .append('=')
                .append(URLEncoder.encode(v == null ? "" : v, StandardCharsets.UTF_8))
                .append('&'));
        sb.setLength(sb.length() - 1);
        return sb.toString();
    }

    // ---------- 通用数值/JSON 小工具 ----------

    public static Double numOrNull(Object v) {
        if (v == null) {
            return null;
        }
        if (v instanceof Number n) {
            return n.doubleValue();
        }
        String s = String.valueOf(v).trim();
        if (s.isEmpty() || s.equals("--") || s.equals("-")) {
            return null;
        }
        double multiplier = 1.0;
        if (s.endsWith("亿")) {
            multiplier = 1e8;
            s = s.substring(0, s.length() - 1);
        } else if (s.endsWith("万")) {
            multiplier = 1e4;
            s = s.substring(0, s.length() - 1);
        }
        s = s.replace(",", "").replaceAll("[^0-9.+-]", "");
        try {
            return Double.parseDouble(s) * multiplier;
        } catch (Exception e) {
            return null;
        }
    }

    public static double num(Object v) {
        Double d = numOrNull(v);
        return d == null ? 0.0 : d;
    }

    public static double round(Object v, int digits) {
        double d = num(v);
        double factor = Math.pow(10, digits);
        return Math.round(d * factor) / factor;
    }

    public static Object jsonScalar(JsonNode n) {
        if (n == null || n.isNull()) {
            return null;
        }
        if (n.isNumber()) {
            return n.doubleValue();
        }
        if (n.isBoolean()) {
            return n.booleanValue();
        }
        return n.asText();
    }
}
