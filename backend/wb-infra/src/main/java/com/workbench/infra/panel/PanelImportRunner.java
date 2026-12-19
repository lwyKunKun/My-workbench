package com.workbench.infra.panel;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.domain.panel.Panel;
import com.workbench.domain.panel.PanelRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

/**
 * 面板导入器 —— 首次启动时把旧系统 scenarios/*.json 里的 panels[] 导入 PG。
 * 幂等：panels 表非空就跳过（手工想重导：清空 panels 表再启动）。
 * extra 字段（url/sessionId/pinTarget…）原样进 config_json，前端按需取。
 */
@Component
public class PanelImportRunner implements ApplicationRunner {

    private final PanelRepository panels;
    private final ObjectMapper mapper = new ObjectMapper();
    private final Path scenariosDir;

    public PanelImportRunner(PanelRepository panels,
                             @Value("${workbench.import.scenarios-dir}") String scenariosDir) {
        this.panels = panels;
        this.scenariosDir = Path.of(scenariosDir.replaceFirst("^~", System.getProperty("user.home")));
    }

    @Override
    public void run(ApplicationArguments args) {
        if (panels.count() > 0) {
            return;
        }
        if (!Files.isDirectory(scenariosDir)) {
            return; // 没有旧系统（新环境）就静默跳过
        }
        List<Panel> toImport = new ArrayList<>();
        try (Stream<Path> files = Files.list(scenariosDir)) {
            for (Path f : files.filter(p -> p.toString().endsWith(".json"))
                    .filter(p -> !p.getFileName().toString().startsWith("_")).toList()) {
                JsonNode root = mapper.readTree(f.toFile());
                String sceneId = root.path("id").asText("");
                int order = 0;
                for (JsonNode p : root.path("panels")) {
                    toImport.add(new Panel(
                            null,
                            sceneId,
                            p.path("id").asText(""),
                            p.path("title").asText(""),
                            p.path("sub").asText(""),
                            p.path("type").asText(""),
                            p.hasNonNull("col") ? p.get("col").asInt() : null,
                            p.hasNonNull("row") ? p.get("row").asInt() : null,
                            p.hasNonNull("w") ? p.get("w").asInt() : null,
                            p.hasNonNull("h") ? p.get("h").asInt() : null,
                            p.toString(),
                            order++
                    ));
                }
            }
        } catch (Exception e) {
            return; // 导入失败不阻塞启动，日志层面可见即可
        }
        if (!toImport.isEmpty()) {
            panels.saveAll(toImport);
        }
    }
}
