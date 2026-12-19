package com.workbench.application.doctor;

import com.workbench.domain.dispatch.DispatchRepository;
import com.workbench.domain.memory.MemoryReader;
import com.workbench.domain.panel.PanelRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * 场景体检（翻译旧 doctor.mjs 的主路径，简化版）：
 * 三件套存在性 / 记忆规模 / 面板完整性 / 挂向本场景的开放派单。
 */
@Service
public class DoctorService {

    public record CheckItem(String name, boolean ok, String detail) {
    }

    private final MemoryReader memory;
    private final PanelRepository panels;
    private final DispatchRepository dispatches;

    public DoctorService(MemoryReader memory, PanelRepository panels, DispatchRepository dispatches) {
        this.memory = memory;
        this.panels = panels;
        this.dispatches = dispatches;
    }

    public List<CheckItem> checkScene(String sceneId) {
        List<CheckItem> items = new ArrayList<>();

        items.add(new CheckItem("身份卡", memory.readText(sceneId + "/身份卡.md").isPresent(),
                memory.readText(sceneId + "/身份卡.md").isPresent() ? "存在" : "缺身份卡.md"));
        boolean hasProject = memory.readText(sceneId + "/项目信息.md").isPresent();
        items.add(new CheckItem("项目信息", hasProject,
                hasProject ? "存在（§〇 开场交接在此）" : "缺项目信息.md"));
        boolean hasIndex = memory.readText(sceneId + "/_文件索引.md").isPresent();
        items.add(new CheckItem("文件索引", hasIndex,
                hasIndex ? "存在" : "缺 _文件索引.md（可不建）"));

        MemoryReader.FileNode tree = memory.tree(sceneId, 4).orElse(null);
        int files = countFiles(tree);
        items.add(new CheckItem("记忆规模", files > 0,
                files + " 个文件 / " + countDirs(tree) + " 个目录"));

        int panelCount = panels.findByScene(sceneId).size();
        items.add(new CheckItem("面板", panelCount > 0, panelCount + " 块面板"));

        long openOrders = dispatches.list(sceneId, 200).stream()
                .filter(o -> sceneId.equals(o.toScene()))
                .filter(o -> "open".equals(o.status()))
                .count();
        items.add(new CheckItem("待办派单", openOrders == 0,
                openOrders == 0 ? "没有挂向本场景的开放派单" : openOrders + " 张开放派单等你回执"));

        return items;
    }

    private static int countFiles(MemoryReader.FileNode n) {
        if (n == null) return 0;
        int sum = n.dir() ? 0 : 1;
        for (MemoryReader.FileNode c : n.children()) sum += countFiles(c);
        return sum;
    }

    private static int countDirs(MemoryReader.FileNode n) {
        if (n == null || !n.dir()) return 0;
        int sum = 1;
        for (MemoryReader.FileNode c : n.children()) sum += countDirs(c);
        return sum;
    }
}
