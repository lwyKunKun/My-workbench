package com.workbench.domain.dispatch;

import java.util.List;
import java.util.Optional;

public interface DispatchRepository {

    DispatchOrder save(DispatchOrder order);

    Optional<DispatchOrder> findById(String hash);

    /** 全部/按场景（发起或接收）列表，时间倒序。 */
    List<DispatchOrder> list(String sceneId, int limit);
}
