package com.workbench.domain.settings;

import java.util.Map;
import java.util.Optional;

/** 应用设置（KV，DB 存储的运行时覆盖配置）。 */
public interface AppSettingRepository {

    Optional<String> get(String key);

    void put(String key, String value);

    void remove(String key);

    Map<String, String> all();
}
