package com.workbench.infra.actlog;

import com.workbench.domain.actlog.ActLog;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "act_logs")
public class ActLogEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Instant ts;
    public String sceneId;
    public Long userId;
    public String actor;
    public String action;
    public String target;
    public String detail;
    public String result;

    protected ActLogEntity() { /* JPA 需要 */ }

    static ActLogEntity fromDomain(ActLog a) {
        ActLogEntity e = new ActLogEntity();
        e.ts = a.ts() == null ? Instant.now() : a.ts();
        e.sceneId = a.sceneId();
        e.userId = a.userId();
        e.actor = a.actor();
        e.action = a.action();
        e.target = a.target();
        e.detail = a.detail();
        e.result = a.result();
        return e;
    }

    ActLog toDomain() {
        return new ActLog(id, ts, sceneId, userId, actor, action, target, detail, result);
    }
}
