package com.workbench.api.kb;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** 知识库问答编排配置：多轮查询改写与空结果拒答（对齐 personal-work AiProperties.Rag）。 */
@Component
@ConfigurationProperties(prefix = "workbench.rag")
public class RagProperties {

    /** 空结果拒答话术 */
    private String noAnswerText = "当前知识库中未检索到与您问题相关的依据，请尝试更换关键词或补充文档。";

    private Rewrite rewrite = new Rewrite();

    public static class Rewrite {
        /** 多轮改写开关（仅 history 非空时才真正发起改写调用） */
        private boolean enabled = true;
        /** 参与改写的最大历史轮数 */
        private int historyTurns = 3;
        /** 改写调用超时（秒），超时降级用原始问题 */
        private int timeoutSeconds = 4;

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public int getHistoryTurns() { return historyTurns; }
        public void setHistoryTurns(int historyTurns) { this.historyTurns = historyTurns; }
        public int getTimeoutSeconds() { return timeoutSeconds; }
        public void setTimeoutSeconds(int timeoutSeconds) { this.timeoutSeconds = timeoutSeconds; }
    }

    public String getNoAnswerText() { return noAnswerText; }
    public void setNoAnswerText(String noAnswerText) { this.noAnswerText = noAnswerText; }
    public Rewrite getRewrite() { return rewrite; }
    public void setRewrite(Rewrite rewrite) { this.rewrite = rewrite; }
}
