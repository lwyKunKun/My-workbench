package com.workbench.api.ai;

import com.workbench.common.exception.ServiceException;

/** AI 模型/功能目录（功能标识由代码定义，对齐 personal-work AiModelType / AiFeature）。 */
public final class AiCatalog {

    private AiCatalog() {}

    /** 模型类型：决定功能可绑定范围与 spec 字段形状 */
    public enum AiModelType {
        CHAT("chat", "对话"),
        IMAGE("image", "绘画"),
        RERANK("rerank", "重排");

        public final String code;
        public final String label;

        AiModelType(String code, String label) {
            this.code = code;
            this.label = label;
        }

        public static AiModelType require(String code) {
            for (AiModelType t : values()) {
                if (t.code.equals(code)) return t;
            }
            throw new ServiceException("不支持的模型类型: " + code);
        }
    }

    /** AI 功能目录：数据库只保存每个功能绑定的默认模型 */
    public enum AiFeature {
        KB_CHAT_ANSWER("kb_chat_answer", "知识库问答", "根据检索到的知识库内容流式生成回答", AiModelType.CHAT, true),
        KB_QUERY_REWRITE("kb_query_rewrite", "多轮问题改写", "把带指代的多轮追问改写为可独立检索的问题", AiModelType.CHAT, false),
        KB_RERANK("kb_rerank", "检索重排", "对知识库召回候选做二阶段精排;未绑定时自动降级为混合检索原序", AiModelType.RERANK, false),
        FLASH_MERGE("flash_merge", "闪念合并整理", "把多条闪念整理成结构化笔记", AiModelType.CHAT, false),
        FLASH_ORGANIZE("flash_organize", "笔记整理", "把单篇笔记整理为结构清晰的 Markdown", AiModelType.CHAT, false),
        GRAPH_PLAN("graph_plan", "图谱规划", "通过多轮澄清生成主轴知识图谱草案并写入图谱", AiModelType.CHAT, false),
        IMAGE_GENERATE("image_generate", "AI 绘画", "绘画工作台默认使用的图像生成模型", AiModelType.IMAGE, true),
        STOCK_REPORT("stock_report", "个股全维度报告", "A股十二章全维度报告的分章 AI 点评与综合评估", AiModelType.CHAT, true),
        STOCK_DS_SYNC("stock_ds_sync", "数据源同步助手", "上游 a-stock-data 数据源更新后生成 Java 移植修改建议", AiModelType.CHAT, true),
        BOOKMARK_ORGANIZE("bookmark_organize", "网页收藏整理", "为网页收藏自动生成分类、标签并翻译外文标题与简介", AiModelType.CHAT, true);

        public final String code;
        public final String label;
        public final String description;
        public final AiModelType modelType;
        /** 功能页面可临时选择其他同类型模型，不改变默认绑定 */
        public final boolean allowOverride;

        AiFeature(String code, String label, String description, AiModelType modelType, boolean allowOverride) {
            this.code = code;
            this.label = label;
            this.description = description;
            this.modelType = modelType;
            this.allowOverride = allowOverride;
        }

        public static AiFeature require(String code) {
            for (AiFeature f : values()) {
                if (f.code.equals(code)) return f;
            }
            throw new ServiceException("未知的 AI 功能: " + code);
        }
    }

    /** 供应商协议（openai-chat 为通用 OpenAI 兼容协议） */
    public static final String[] PROTOCOLS = {"openai-chat", "zhipu", "volc", "minimax", "openrouter"};
}
