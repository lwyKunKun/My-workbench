package com.workbench.api.stock;

import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * 申万行业归属变迁史（上游 §6.7 / v3.11.4 #73）：
 * 下载申万官方 StockClassifyUse_stock.xls（仅代码无中文名），按查询日取最近生效的归属，消除前视偏差。
 * 表格约 1.2MB / 1.3 万行，进程内缓存至当日失效。
 */
@Service
public class SwIndustryClient {

    private static final Logger log = LoggerFactory.getLogger(SwIndustryClient.class);

    private static final String SW_URL =
            "https://www.swsresearch.com/swindex/pdf/SwClass2021/StockClassifyUse_stock.xls";

    /** 当日缓存（整表），跨日失效 */
    private volatile String cacheDay;
    private volatile AtomicReference<List<Map<String, Object>>> cacheRef = new AtomicReference<>();

    /** 行业归属查询：取不晚于 asOf 的最后一次调整（同一生效日取最后一条）。asOf 空则取今天。 */
    public Map<String, Object> industryAsOf(String code, String asOf) {
        String norm = code == null ? "" : code.trim();
        if (norm.length() < 6) norm = String.format(Locale.ROOT, "%06d", Long.parseLong(norm.isEmpty() ? "0" : norm));
        else if (norm.length() > 6) norm = norm.substring(norm.length() - 6);
        String day = (asOf == null || asOf.isBlank())
                ? LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
                : LocalDate.parse(asOf.trim(), DateTimeFormatter.ISO_LOCAL_DATE).format(DateTimeFormatter.ISO_LOCAL_DATE);

        List<Map<String, Object>> table = table();
        // 过滤：该股票、计入日期 <= asOf；取最近生效日的最后一条（含同日修订）
        Map<String, Object> best = null;
        String bestDate = null;
        for (Map<String, Object> r : table) {
            if (!norm.equals(r.get("code"))) continue;
            String startDate = String.valueOf(r.get("since"));
            if (startDate.compareTo(day) > 0) continue;
            if (bestDate == null || startDate.compareTo(bestDate) >= 0) {
                bestDate = startDate;
                best = r;
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("code", norm);
        out.put("as_of", day);
        if (best == null) {
            out.put("found", false);
            return out;
        }
        out.put("found", true);
        out.put("industry_code", best.get("industry_code"));
        out.put("l1_code", best.get("l1_code"));
        out.put("l2_code", best.get("l2_code"));
        out.put("since", bestDate);
        return out;
    }

    /** 拉取并解析整张变迁表（带当日缓存）。数据源优先级：OSS 本地兜底文件 → 申万官网在线下载。 */
    private synchronized List<Map<String, Object>> table() {
        String today = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE);
        if (today.equals(cacheDay)) {
            List<Map<String, Object>> cached = cacheRef.get();
            if (cached != null) return cached;
        }
        byte[] bytes = loadXls();
        List<Map<String, Object>> rows = parseXls(bytes);
        cacheDay = today;
        cacheRef.set(rows);
        log.info("申万行业变迁表加载 {} 行", rows.size());
        return rows;
    }

    /** 优先 WB_OSS_ROOT/sw/StockClassifyUse_stock.xls（宿主侧维护）；缺失时在线下载。 */
    private byte[] loadXls() {
        String ossRoot = System.getenv("WB_OSS_ROOT");
        if (ossRoot != null && !ossRoot.isBlank()) {
            try {
                Path local = Path.of(ossRoot, "sw", "StockClassifyUse_stock.xls");
                if (Files.isRegularFile(local)) {
                    byte[] bytes = Files.readAllBytes(local);
                    log.info("申万行业表读取本地兜底文件 {} ({} bytes)", local, bytes.length);
                    return bytes;
                }
            } catch (Exception e) {
                log.warn("读取本地申万表失败，回落在线下载：{}", e.getMessage());
            }
        }
        return SimpleHttp.getBytes(SW_URL, Map.of("User-Agent", "Mozilla/5.0"),
                java.time.Duration.ofSeconds(60));
    }

    private List<Map<String, Object>> parseXls(byte[] bytes) {
        List<Map<String, Object>> out = new ArrayList<>();
        try (Workbook wb = new HSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet sheet = wb.getSheetAt(0);
            Row header = sheet.getRow(sheet.getFirstRowNum());
            Map<Integer, String> cols = new LinkedHashMap<>();
            for (Cell c : header) {
                String name = str(c);
                if (name != null && !name.isBlank()) cols.put(c.getColumnIndex(), name.trim());
            }
            Integer codeCol = requireCol(cols, "股票代码");
            Integer dateCol = requireCol(cols, "计入日期");
            Integer indCol = requireCol(cols, "行业代码");
            for (int i = sheet.getFirstRowNum() + 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                String code = zfill6(str(row.getCell(codeCol)));
                String industry = zfill6(str(row.getCell(indCol)));
                String since = str(row.getCell(dateCol));
                if (code == null || industry == null || since == null) continue;
                since = since.length() >= 10 ? since.substring(0, 10) : since;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("code", code);
                m.put("industry_code", industry);
                m.put("l1_code", industry.substring(0, 2) + "0000");
                m.put("l2_code", industry.substring(0, 4) + "00");
                m.put("since", since);
                out.add(m);
            }
        } catch (Exception e) {
            throw new RuntimeException("申万行业表解析失败：" + e.getMessage(), e);
        }
        // 排序（code, since）保证稳定
        out.sort(Comparator
                .comparing((Map<String, Object> m) -> (String) m.get("code"))
                .thenComparing(m -> (String) m.get("since")));
        return out;
    }

    private static Integer requireCol(Map<Integer, String> cols, String name) {
        return cols.entrySet().stream()
                .filter(e -> name.equals(e.getValue()))
                .map(e -> e.getKey())
                .findFirst()
                .orElseThrow(() -> new RuntimeException("申万表结构变了，缺列「" + name + "」；实际列=" + cols.values()));
    }

    private static String str(Cell cell) {
        if (cell == null) return null;
        if (cell.getCellType() == CellType.STRING) return cell.getStringCellValue().trim();
        if (cell.getCellType() == CellType.NUMERIC) {
            // 日期列常被 Excel 存成数值日期；POI 判断
            if (org.apache.poi.ss.usermodel.DateUtil.isCellDateFormatted(cell)) {
                return cell.getLocalDateTimeCellValue()
                        .format(DateTimeFormatter.ofPattern("yyyy-MM-dd"));
            }
            double v = cell.getNumericCellValue();
            if (v == Math.rint(v)) return String.valueOf((long) v);
            return String.valueOf(v);
        }
        if (cell.getCellType() == CellType.FORMULA) {
            try {
                return cell.getStringCellValue().trim();
            } catch (Exception ignored) {
                return String.valueOf(cell.getNumericCellValue());
            }
        }
        return null;
    }

    private static String zfill6(String v) {
        if (v == null) return null;
        String s = v.trim();
        if (s.isEmpty()) return null;
        if (s.contains(".")) s = s.substring(0, s.indexOf('.'));
        return s.length() >= 6 ? s.substring(s.length() - 6) : String.format(Locale.ROOT, "%06d", Long.parseLong(s));
    }
}
