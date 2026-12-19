package com.workbench.infra.panel;

import com.workbench.domain.panel.Panel;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "panels")
public class PanelEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public String sceneId;
    public String panelKey;
    public String title;
    public String sub;
    public String type;
    public Integer col;
    public Integer row;
    public Integer w;
    public Integer h;

    /** 完整面板配置原样存 jsonb。 */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    public String configJson;

    public Integer sortOrder;

    protected PanelEntity() { /* JPA 需要 */ }

    static PanelEntity fromDomain(Panel p) {
        PanelEntity e = new PanelEntity();
        if (p.id() != null) e.id = p.id();
        e.sceneId = p.sceneId();
        e.panelKey = p.panelKey();
        e.title = p.title();
        e.sub = p.sub();
        e.type = p.type();
        e.col = p.col();
        e.row = p.row();
        e.w = p.w();
        e.h = p.h();
        e.configJson = p.configJson();
        e.sortOrder = p.sortOrder();
        return e;
    }

    Panel toDomain() {
        return new Panel(id, sceneId, panelKey, title, sub, type,
                col, row, w, h, configJson, sortOrder);
    }
}
