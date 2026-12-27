package com.workbench.api.admin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.common.exception.ServiceException;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/** 从公开 GitHub API 拉取仓库元信息与 README（不落库）。 */
public final class GitHubRemoteFetcher {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private GitHubRemoteFetcher() {}

    public static Map<String, Object> preview(String repoUrl) {
        String[] ownerRepo = parseOwnerRepo(repoUrl);
        String owner = ownerRepo[0];
        String name = ownerRepo[1];
        try {
            JsonNode repoJson = getJson("https://api.github.com/repos/" + owner + "/" + name);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("owner", repoJson.path("owner").path("login").asText(owner));
            out.put("repoName", repoJson.path("name").asText(name));
            out.put("repoUrl", repoJson.path("html_url").asText("https://github.com/" + owner + "/" + name));
            out.put("title", repoJson.path("name").asText(name));
            out.put("description", repoJson.path("description").asText(""));
            out.put("language", repoJson.path("language").isNull() ? "" : repoJson.path("language").asText(""));
            out.put("stars", repoJson.path("stargazers_count").asInt(0));

            String readme = "";
            HttpResponse<String> readmeResp = HTTP.send(
                    HttpRequest.newBuilder(URI.create("https://api.github.com/repos/" + owner + "/" + name + "/readme"))
                            .timeout(Duration.ofSeconds(10))
                            .header("Accept", "application/vnd.github+json")
                            .header("User-Agent", "workbench-admin")
                            .GET().build(),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (readmeResp.statusCode() == 200) {
                JsonNode rj = JSON.readTree(readmeResp.body());
                String content = rj.path("content").asText("");
                if (!content.isBlank()) {
                    readme = new String(Base64.getMimeDecoder().decode(content.replace("\n", "")), StandardCharsets.UTF_8);
                }
            }
            if (readme.length() > 200000) readme = readme.substring(0, 200000);
            out.put("readmeContent", readme);
            return out;
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceException("抓取 GitHub 失败：" + e.getMessage());
        }
    }

    private static JsonNode getJson(String url) throws Exception {
        HttpResponse<String> resp = HTTP.send(
                HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(10))
                        .header("Accept", "application/vnd.github+json")
                        .header("User-Agent", "workbench-admin")
                        .GET().build(),
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() == 404) throw new ServiceException("GitHub 仓库不存在或为私有仓库（HTTP 404）");
        if (resp.statusCode() == 403) throw new ServiceException("GitHub API 访问受限（限流或无权限，HTTP 403）");
        if (resp.statusCode() != 200) throw new ServiceException("GitHub API 返回 HTTP " + resp.statusCode());
        return JSON.readTree(resp.body());
    }

    public static String[] parseOwnerRepo(String repoUrl) {
        if (repoUrl == null || repoUrl.isBlank()) throw new ServiceException("仓库地址不能为空");
        String s = repoUrl.trim();
        if (s.endsWith(".git")) s = s.substring(0, s.length() - 4);
        if (s.startsWith("git@github.com:")) s = s.substring("git@github.com:".length());
        else {
            URI uri = URI.create(s.contains("://") ? s : "https://" + s);
            if (!uri.getHost().endsWith("github.com")) throw new ServiceException("仅支持 github.com 仓库地址");
            s = uri.getPath();
        }
        String[] parts = s.replaceAll("^/+|/+$", "").split("/");
        if (parts.length < 2 || parts[0].isBlank() || parts[1].isBlank()) {
            throw new ServiceException("无法解析 owner/repo，正确格式：https://github.com/owner/repo");
        }
        return new String[]{parts[0], parts[1]};
    }
}
