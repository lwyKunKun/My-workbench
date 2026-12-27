package com.workbench.api.stock;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 报告与快照磁盘存储（对齐桌面端 data/ 目录布局）：
 * reports/{day}_{code}.json + .md、tasks/{code}.json、snapshots/{day}_{code}.json。
 */
@Service
public class StockReportStore {

    private static final ObjectMapper OM = SimpleHttp.OM;
    private static final Pattern DAY_RE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");

    public final Path dataDir;
    public final Path reportDir;
    public final Path taskDir;
    public final Path snapshotDir;

    public StockReportStore(@Value("${workbench.stock.data-dir:~/Documents/workbench-oss/stock}") String dataDir) {        String dir = dataDir.startsWith("~")
                ? System.getProperty("user.home") + dataDir.substring(1)
                : dataDir;
        this.dataDir = Path.of(dir);
        this.reportDir = this.dataDir.resolve("reports");
        this.taskDir = this.dataDir.resolve("tasks");
        this.snapshotDir = this.dataDir.resolve("snapshots");
        try {
            Files.createDirectories(reportDir);
            Files.createDirectories(taskDir);
            Files.createDirectories(snapshotDir);
        } catch (IOException e) {
            throw new RuntimeException("无法创建股票数据目录: " + dir, e);
        }
    }

    public Map<String, Object> loadReport(String code) {
        return loadReport(code, null);
    }

    public Map<String, Object> loadReport(String code, String day) {
        return readJson(reportPath(code, day));
    }

    public Path reportPath(String code, String day) {
        String d = (day == null || day.isEmpty()) ? today() : validatedDay(day);
        return reportDir.resolve(d + "_" + code + ".json");
    }

    public Path markdownPath(String code, String day) {
        String d = (day == null || day.isEmpty()) ? today() : validatedDay(day);
        return reportDir.resolve(d + "_" + code + ".md");
    }

    public void saveReport(String code, String day, Map<String, Object> report, String markdown) {
        writeJson(reportPath(code, day), report);
        writeText(markdownPath(code, day), markdown);
    }

    public Path taskPath(String code) {
        return taskDir.resolve(code + ".json");
    }

    public Map<String, Object> loadTask(String code) {
        return readJson(taskPath(code));
    }

    public void saveTask(String code, Map<String, Object> task) {
        writeJson(taskPath(code), task);
    }

    /** 扫描报告目录列出归档（按日期倒序）。 */
    public List<Map<String, Object>> listReports() {
        List<Map<String, Object>> out = new ArrayList<>();
        try (var stream = Files.list(reportDir)) {
            List<Path> files = stream
                    .filter(p -> p.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing((Path p) -> p.getFileName().toString()).reversed())
                    .toList();
            for (Path f : files) {
                Map<String, Object> report = readJson(f);
                if (report == null) {
                    continue;
                }
                String fileName = f.getFileName().toString();
                String date = fileName.substring(0, Math.min(10, fileName.length()));
                Map<String, Object> item = new java.util.LinkedHashMap<>();
                item.put("date", date);
                item.put("trade_date", date);
                item.put("code", report.get("code") != null ? report.get("code") : fileName);
                item.put("name", report.get("name"));
                Map<String, Object> meta = report.get("meta") instanceof Map<?, ?> m
                        ? (Map<String, Object>) m : Map.of();
                item.put("generated_at", meta.get("generated_at"));
                item.put("has_markdown", report.get("markdown") != null);
                out.add(item);
            }
        } catch (IOException ignored) {
            // 目录不可读返回空列表
        }
        return out;
    }

    public static String today() {
        return LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE);
    }

    public static String validatedDay(String day) {
        if (!DAY_RE.matcher(day).matches()) {
            throw new IllegalArgumentException("date 须为 YYYY-MM-DD");
        }
        LocalDate.parse(day);
        return day;
    }

    public static Map<String, Object> readJson(Path path) {
        try {
            if (!Files.exists(path)) {
                return null;
            }
            return OM.readValue(Files.readString(path), new TypeReference<>() {});
        } catch (Exception e) {
            return null;
        }
    }

    public static void writeJson(Path path, Object data) {
        try {
            Files.createDirectories(path.getParent());
            Path tmp = path.resolveSibling("." + path.getFileName() + "." + System.nanoTime() + ".tmp");
            Files.writeString(tmp, OM.writeValueAsString(data),
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
            Files.move(tmp, path, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new RuntimeException("写入文件失败: " + path.getFileName(), e);
        }
    }

    public static void writeText(Path path, String content) {
        try {
            Files.createDirectories(path.getParent());
            Path tmp = path.resolveSibling("." + path.getFileName() + "." + System.nanoTime() + ".tmp");
            Files.writeString(tmp, content, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
            Files.move(tmp, path, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new RuntimeException("写入文本失败: " + path.getFileName(), e);
        }
    }
}
