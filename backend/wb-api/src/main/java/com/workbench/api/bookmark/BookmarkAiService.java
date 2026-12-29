package com.workbench.api.bookmark;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workbench.api.ai.AiCatalog;
import com.workbench.api.admin.AiUsageService;
import com.workbench.api.kb.AiChatModelResolver;
import com.workbench.common.exception.ServiceException;
import com.workbench.infra.bookmark.BookmarkCategoryEntity;
import com.workbench.infra.bookmark.BookmarkCategoryJpa;
import com.workbench.infra.bookmark.BookmarkEntity;
import com.workbench.infra.bookmark.BookmarkJpa;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 网页收藏 AI 助手：基于模型中心「网页收藏整理」功能绑定（bookmark_organize）自动生成分类、标签，并为外文标题生成中文译名（原标题始终保留，译名单独存放）。
 */
@Service
public class BookmarkAiService {

    private static final int SINGLE_MAX_TOKENS = 900;
    private static final int BATCH_MAX_TOKENS = 2200;
    private static final int BATCH_GROUP_SIZE = 5;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final String RULES = """
            请为网页收藏生成以下信息，并严格遵守规则：
            1. 标题与翻译（title、translatedTitle）——原标题永远保留，中文译名只放在下方字段：
               - title：必须原样保留「当前标题」一字不差（包括标点与大小写）；绝不把 title 改成中文。
               - 若「当前标题」是外文（英文/日文等），再给出准确、简洁的中文译名放入 translatedTitle（一般 4~20 字，可保留品牌名如 GitHub、Figma）。
               - 若「当前标题」本身已是中文且表意清楚，translatedTitle 必须返回空字符串 ""。
               - 仅当「当前标题」未提供（显示为「（未提供）」）时，才根据网址与描述拟定一个简洁中文标题写入 title，translatedTitle 返回 ""。
            2. 分类（categoryName、isNewCategory）——坚持「高度契合才复用，宁可新建也不硬塞」：
               - 先逐个审视「现有分类列表」中的每个分类名：只有当该分类与网页的核心主题高度契合、归入后找起来顺理成章时，才选用现有分类（名称原样输出、一字不差），此时 isNewCategory=false。
               - 如果现有分类与网页核心主题关系不大、只是勉强沾边，必须自拟一个更贴切的新分类，绝不硬塞进现有分类（反例：不要把「中文开发者社区」或「互联网域名管理机构」塞进「UI设计」）。此时给出 2~6 个字的通用中文分类名（例如：AI 工具、开发框架、技术社区、设计灵感、效率办公、新闻资讯、影音娱乐、购物生活、学习资料、金融理财、网络基础），isNewCategory=true。
               - 若现有分类列表为空 []，直接自拟分类并令 isNewCategory=true。
            3. 标签（tags）：给出 3~5 个精准的中文短标签（知名技术/品牌词可保留英文，如 Vue、Docker），每个 2~10 字，不要带 # 号，用数组返回。
            4. 简介与翻译（description、translatedDescription）——原描述永远保留，中文译名只放在下方字段：
               - description：若提供了「网页描述」，必须原样保留一字不差，绝不改成中文。
               - 若原描述是外文，再给出一句 25~60 字的通顺中文译写放入 translatedDescription。
               - 若原描述本身已是中文，translatedDescription 必须返回空字符串 ""。
               - 仅当「网页描述」未提供（显示为「（无）」）时，才根据网址与标题拟定一句 25~60 字中文简介写入 description，translatedDescription 返回 ""。
            """;

    private final AiChatModelResolver chatResolver;
    private final AiUsageService usageService;
    private final BookmarkJpa bookmarks;
    private final BookmarkCategoryJpa categories;

    public BookmarkAiService(AiChatModelResolver chatResolver, AiUsageService usageService,
                             BookmarkJpa bookmarks, BookmarkCategoryJpa categories) {
        this.chatResolver = chatResolver;
        this.usageService = usageService;
        this.bookmarks = bookmarks;
        this.categories = categories;
    }

    /** 单条 AI 整理建议（纯建议不写库，前端确认保存时再落库） */
    public BookmarkAiSuggestVo suggest(Map<String, Object> body) {
        String url = str(body.get("url")).trim();
        if (url.isEmpty()) throw new ServiceException("请先输入网页地址再进行 AI 整理");
        if (url.length() > 2000) throw new ServiceException("网址长度不能超过 2000 个字符");
        String title = str(body.get("title")).trim();
        String description = str(body.get("description")).trim();

        List<String> catNames = categories.findAllByOrderBySortAscIdAsc().stream().map(c -> c.name).toList();
        String prompt = buildSinglePrompt(url, title, description, catNames);

        AiChatModelResolver.Resolved resolved = chatResolver.resolve(AiCatalog.AiFeature.BOOKMARK_ORGANIZE);
        Map<String, Object> data = callForObject(resolved, prompt);
        return toSuggestVo(data, url, title, description, catNames, resolved.modelName());
    }

    /**
     * 批量整理存量网页：针对未分类、缺标签或外文标题未翻译的收藏，分批调 AI 补全。
     * 只补空白项与翻译标题，绝不删除用户已有标签、绝不覆盖用户手写备注或已有分类。
     */
    @Transactional
    public Map<String, Object> batchOrganize(Map<String, Object> body) {
        int limit = body != null && body.get("limit") instanceof Number n ? n.intValue() : 20;
        limit = Math.max(1, Math.min(50, limit));

        List<BookmarkEntity> all = bookmarks.findAll();
        List<BookmarkEntity> candidates = new ArrayList<>();
        for (BookmarkEntity e : all) {
            if (needsOrganize(e)) candidates.add(e);
        }
        candidates.sort((a, b) -> Integer.compare(a.id, b.id));
        int remainingBefore = candidates.size();
        List<BookmarkEntity> toProcess = candidates.subList(0, Math.min(limit, candidates.size()));

        List<String> catNames = categories.findAllByOrderBySortAscIdAsc().stream().map(c -> c.name).toList();
        Map<String, Integer> catCache = new LinkedHashMap<>();
        for (BookmarkCategoryEntity c : categories.findAll()) {
            catCache.put(c.name.toLowerCase(Locale.ROOT), c.id);
        }
        int[] sortCounter = { nextCategorySort() };

        AiChatModelResolver.Resolved resolved = chatResolver.resolve(AiCatalog.AiFeature.BOOKMARK_ORGANIZE);
        List<BookmarkEntity> dirty = new ArrayList<>();
        int failed = 0;

        for (int i = 0; i < toProcess.size(); i += BATCH_GROUP_SIZE) {
            List<BookmarkEntity> group = toProcess.subList(i, Math.min(i + BATCH_GROUP_SIZE, toProcess.size()));
            try {
                String prompt = buildBatchPrompt(group, catNames);
                List<Map<String, Object>> items = callForArray(resolved, prompt);
                Map<Integer, Map<String, Object>> byIndex = new LinkedHashMap<>();
                for (Map<String, Object> m : items) {
                    Integer idx = toInt(m.get("index"));
                    if (idx != null) byIndex.put(idx, m);
                }
                for (int j = 0; j < group.size(); j++) {
                    BookmarkEntity e = group.get(j);
                    Map<String, Object> r = byIndex.get(j + 1);
                    if (r == null) {
                        failed++;
                        continue;
                    }
                    boolean changed = applyAiResult(e, r, catCache, sortCounter);
                    if (changed) dirty.add(e);
                }
            } catch (Exception ex) {
                failed += group.size();
            }
        }
        if (!dirty.isEmpty()) {
            bookmarks.saveAll(dirty);
            bookmarks.flush();
        }

        // 重新统计剩余待整理数（严格递减，前端据此安全循环，绝不死循环）
        int remainingAfter = 0;
        for (BookmarkEntity e : bookmarks.findAll()) {
            if (needsOrganize(e)) remainingAfter++;
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("requested", toProcess.size());
        result.put("processed", dirty.size());
        result.put("failed", failed);
        result.put("remainingBefore", remainingBefore);
        result.put("remaining", remainingAfter);
        return result;
    }

    // ======================== 内部实现 ========================

    private boolean needsOrganize(BookmarkEntity e) {
        boolean noCat = e.categoryId == null;
        boolean noTags = !StringUtils.hasText(e.tags);
        boolean untranslatedForeignTitle = !StringUtils.hasText(e.translatedTitle) && looksNonChinese(e.title);
        boolean untranslatedForeignDesc = StringUtils.hasText(e.description)
                && !StringUtils.hasText(e.translatedDescription)
                && looksNonChinese(e.description);
        return noCat || noTags || untranslatedForeignTitle || untranslatedForeignDesc;
    }

    /** 判断标题是否明显以非中文文字为主（中文字符占比低于 20%） */
    static boolean looksNonChinese(String title) {
        if (!StringUtils.hasText(title)) return false;
        int letters = 0;
        int cjk = 0;
        for (int i = 0; i < title.length(); i++) {
            char ch = title.charAt(i);
            if (ch >= 0x4e00 && ch <= 0x9fff) {
                cjk++;
                letters++;
            } else if (Character.isLetter(ch)) {
                letters++;
            }
        }
        return letters > 0 && cjk < Math.max(2, letters * 0.2);
    }

    private boolean applyAiResult(BookmarkEntity e, Map<String, Object> r,
                                  Map<String, Integer> catCache, int[] sortCounter) {
        boolean changed = false;
        // 1. 中文译名：原标题 title 永远不动；仅在尚无译名、且标题明显为外文时写入 translatedTitle
        String aiTranslated = str(r.get("translatedTitle")).trim();
        if (!StringUtils.hasText(aiTranslated)) {
            // 兼容模型偶发仍用旧字段名
            aiTranslated = str(r.get("originTitle")).trim();
        }
        String aiTitle = str(r.get("title")).trim();
        // 若模型误把中文写进 title、原文写进其它字段，尝试纠正：title 应等于库中原标题
        if (StringUtils.hasText(aiTitle) && looksNonChinese(aiTitle) && !aiTitle.equals(e.title)
                && StringUtils.hasText(aiTranslated) && !looksNonChinese(aiTranslated)) {
            // 模型把原文放进了 title、译名放进了 translatedTitle，但原文与库不一致时仍以库中 title 为准
            aiTranslated = StringUtils.hasText(aiTranslated) ? aiTranslated : "";
        } else if (StringUtils.hasText(aiTitle) && !looksNonChinese(aiTitle) && aiTitle.equals(e.title) == false
                && looksNonChinese(e.title) && !StringUtils.hasText(aiTranslated)) {
            // 模型把中文译名写进了 title、没给 translatedTitle：把中文挪到译名字段，title 保持库中原文
            aiTranslated = aiTitle;
        }
        if (!StringUtils.hasText(e.translatedTitle) && StringUtils.hasText(aiTranslated)
                && !aiTranslated.equals(e.title) && looksNonChinese(e.title)) {
            e.translatedTitle = truncate(aiTranslated, 300);
            changed = true;
        }

        // 2. 分类：仅在原本未分类时归类（已有分类尊重不动）
        if (e.categoryId == null) {
            String catName = str(r.get("categoryName")).trim();
            if (StringUtils.hasText(catName)) {
                Integer catId = resolveOrCreateCategory(catName, catCache, sortCounter);
                if (catId != null) {
                    e.categoryId = catId;
                    changed = true;
                }
            }
        }

        // 3. 标签：并集合并（保留用户已有标签）
        List<String> aiTags = parseTags(r.get("tags"));
        if (!aiTags.isEmpty()) {
            Set<String> merged = new LinkedHashSet<>(splitTags(e.tags));
            merged.addAll(aiTags);
            String joined = truncate(String.join(",", merged), 500);
            if (!joined.equals(e.tags == null ? "" : e.tags)) {
                e.tags = joined;
                changed = true;
            }
        }

        // 4. 简介：原描述 description 永远不动；仅补空白，或为外文描述补中文译名
        String aiDesc = str(r.get("description")).trim();
        String aiDescTranslated = str(r.get("translatedDescription")).trim();
        if (!StringUtils.hasText(e.description) && StringUtils.hasText(aiDesc)) {
            // 无原描述时允许写入 AI 拟定的中文简介
            e.description = truncate(aiDesc, 1000);
            changed = true;
        }
        if (!StringUtils.hasText(e.translatedDescription) && StringUtils.hasText(e.description) && looksNonChinese(e.description)) {
            String td = aiDescTranslated;
            // 兼容：模型误把中文写进 description 字段、没给 translatedDescription
            if (!StringUtils.hasText(td) && StringUtils.hasText(aiDesc) && !looksNonChinese(aiDesc) && !aiDesc.equals(e.description)) {
                td = aiDesc;
            }
            if (StringUtils.hasText(td) && !td.equals(e.description)) {
                e.translatedDescription = truncate(td, 1000);
                changed = true;
            }
        }

        if (changed) e.updateTime = Instant.now();
        return changed;
    }

    private Integer resolveOrCreateCategory(String rawName, Map<String, Integer> cache, int[] sortCounter) {
        String name = truncate(rawName.trim(), 100);
        if (name.isEmpty()) return null;
        String key = name.toLowerCase(Locale.ROOT);
        if (cache.containsKey(key)) return cache.get(key);
        // 忽略大小写匹配现有分类，防止模型大小写差异创建重复目录
        for (Map.Entry<String, Integer> en : cache.entrySet()) {
            if (en.getKey().equalsIgnoreCase(name)) {
                cache.put(key, en.getValue());
                return en.getValue();
            }
        }
        BookmarkCategoryEntity c = new BookmarkCategoryEntity();
        c.name = name;
        c.sort = sortCounter[0]++;
        c.createTime = Instant.now();
        c.updateTime = c.createTime;
        Integer id = categories.save(c).id;
        cache.put(key, id);
        return id;
    }

    private BookmarkAiSuggestVo toSuggestVo(Map<String, Object> data, String url, String inputTitle,
                                            String inputDescription, List<String> catNames, String modelName) {
        // title 始终为原标题：优先用户输入，其次 AI 仅在用户未提供标题时才允许拟定
        String aiTitle = str(data.get("title")).trim();
        String aiTranslated = str(data.get("translatedTitle")).trim();
        if (!StringUtils.hasText(aiTranslated)) {
            aiTranslated = str(data.get("originTitle")).trim(); // 兼容旧字段名
        }

        String finalTitle;
        String translated;
        if (StringUtils.hasText(inputTitle)) {
            finalTitle = truncate(inputTitle, 300);
            // 用户已有原标题：译名取 AI 的 translatedTitle；若 AI 误把中文放进 title 则挪过来
            if (StringUtils.hasText(aiTranslated) && !aiTranslated.equals(finalTitle) && !looksNonChinese(aiTranslated)) {
                translated = aiTranslated;
            } else if (StringUtils.hasText(aiTitle) && !aiTitle.equals(finalTitle) && !looksNonChinese(aiTitle)
                    && looksNonChinese(finalTitle)) {
                translated = aiTitle;
            } else {
                translated = "";
            }
        } else {
            // 无原标题：允许 AI 拟定中文 title，无译名
            finalTitle = StringUtils.hasText(aiTitle) ? aiTitle : displayHost(url);
            finalTitle = truncate(finalTitle, 300);
            translated = "";
        }
        if (!StringUtils.hasText(translated) || translated.equals(finalTitle)) {
            translated = "";
        } else {
            translated = truncate(translated, 300);
        }

        String catName = str(data.get("categoryName")).trim();
        Integer catId = null;
        boolean isNew = false;
        if (StringUtils.hasText(catName)) {
            catName = truncate(catName, 100);
            for (BookmarkCategoryEntity c : categories.findAll()) {
                if (c.name.equalsIgnoreCase(catName)) {
                    catId = c.id;
                    catName = c.name;
                    break;
                }
            }
            if (catId == null) {
                // 后端二次核对：AI 声称是已有分类但库里没有时，降级按新分类处理；isNewCategory 以库中是否存在为准
                isNew = true;
            } else {
                isNew = false;
            }
        }

        // description 始终为原描述；translatedDescription 为中文译名
        String aiDesc = str(data.get("description")).trim();
        String aiDescTranslated = str(data.get("translatedDescription")).trim();
        String finalDesc;
        String descTranslated;
        if (StringUtils.hasText(inputDescription)) {
            finalDesc = truncate(inputDescription, 1000);
            if (StringUtils.hasText(aiDescTranslated) && !aiDescTranslated.equals(finalDesc) && !looksNonChinese(aiDescTranslated)) {
                descTranslated = aiDescTranslated;
            } else if (StringUtils.hasText(aiDesc) && !aiDesc.equals(finalDesc) && !looksNonChinese(aiDesc)
                    && looksNonChinese(finalDesc)) {
                descTranslated = aiDesc;
            } else {
                descTranslated = "";
            }
        } else {
            finalDesc = StringUtils.hasText(aiDesc) ? truncate(aiDesc, 1000) : "";
            descTranslated = "";
        }
        if (!StringUtils.hasText(descTranslated) || descTranslated.equals(finalDesc)) {
            descTranslated = "";
        } else {
            descTranslated = truncate(descTranslated, 1000);
        }

        return new BookmarkAiSuggestVo(
                finalTitle,
                translated,
                catId,
                catName,
                isNew,
                parseTags(data.get("tags")),
                finalDesc,
                descTranslated,
                modelName
        );
    }

    private String buildSinglePrompt(String url, String title, String description, List<String> catNames) {
        return "你是网页收藏整理助手。" + RULES + "\n" + buildOutputFormatRule(false) + "\n\n"
                + "【现有分类列表】\n" + writeJsonQuietly(catNames) + "\n\n"
                + "【待整理网页】\n"
                + "网址：" + url + "\n"
                + "当前标题：" + (StringUtils.hasText(title) ? title : "（未提供）") + "\n"
                + "网页描述：" + (StringUtils.hasText(description) ? truncate(description, 400) : "（无）");
    }

    private String buildBatchPrompt(List<BookmarkEntity> group, List<String> catNames) {
        Map<Integer, String> catIdToName = new LinkedHashMap<>();
        for (BookmarkCategoryEntity c : categories.findAll()) {
            catIdToName.put(c.id, c.name);
        }
        StringBuilder sb = new StringBuilder();
        sb.append("你是网页收藏整理助手，请一次整理以下 ").append(group.size()).append(" 个网页收藏。").append(RULES).append('\n');
        sb.append("对每个网页：若其当前分类已有值且不为空则无需更换分类，仅在合适时沿用该分类名；若标注「未分类」则必须给出分类。已补标签可在此基础上继续补充或沿用。\n");
        sb.append(buildOutputFormatRule(true)).append("\n\n");
        sb.append("【现有分类列表】\n").append(writeJsonQuietly(catNames)).append("\n\n【待整理网页列表】\n");
        for (int i = 0; i < group.size(); i++) {
            BookmarkEntity e = group.get(i);
            String curCat = e.categoryId != null ? catIdToName.get(e.categoryId) : null;
            sb.append(i + 1).append(". 网址：").append(e.url)
                    .append(" | 当前标题：").append(e.title)
                    .append(" | 当前分类：").append(StringUtils.hasText(curCat) ? curCat : "未分类")
                    .append(" | 网页描述：").append(StringUtils.hasText(e.description) ? truncate(e.description, 200) : "无").append('\n');
        }
        return sb.toString();
    }

    private String buildOutputFormatRule(boolean batch) {
        if (batch) {
            return "【输出要求】只输出一个合法 JSON 数组，不要输出任何解释文字或 Markdown 代码块。数组长度必须与输入网页数量一致，每个对象包含字段："
                    + "{\"index\":序号数字,\"title\":\"原标题原样\",\"translatedTitle\":\"中文译名或空\",\"categoryName\":\"...\",\"isNewCategory\":false,\"tags\":[\"标签1\",\"标签2\"],\"description\":\"...\"}";
        }
        return "【输出要求】只输出一个合法 JSON 对象，不要输出任何解释文字或 Markdown 代码块。字段结构严格如下："
                + "{\"title\":\"原标题原样\",\"translatedTitle\":\"中文译名或空字符串\",\"categoryName\":\"...\",\"isNewCategory\":false,\"tags\":[\"标签1\",\"标签2\",\"标签3\"],\"description\":\"...\"}";
    }

    private Map<String, Object> callForObject(AiChatModelResolver.Resolved resolved, String prompt) {
        String out = callModel(resolved, prompt, SINGLE_MAX_TOKENS);
        try {
            return MAPPER.readValue(extractJsonBlock(out, '{', '}'), new TypeReference<Map<String, Object>>() {});
        } catch (Exception firstError) {
            // 解析失败重试一次，要求模型只输出纯 JSON
            String retry = callModel(resolved, prompt + "\n\n注意：上一次回复不是合法 JSON，这次请只输出纯 JSON 对象，不要任何代码块标记。", SINGLE_MAX_TOKENS);
            try {
                return MAPPER.readValue(extractJsonBlock(retry, '{', '}'), new TypeReference<Map<String, Object>>() {});
            } catch (Exception secondError) {
                throw new ServiceException("AI 返回格式异常，请稍后重试");
            }
        }
    }

    private List<Map<String, Object>> callForArray(AiChatModelResolver.Resolved resolved, String prompt) {
        String out = callModel(resolved, prompt, BATCH_MAX_TOKENS);
        try {
            return MAPPER.readValue(extractJsonBlock(out, '[', ']'), new TypeReference<List<Map<String, Object>>>() {});
        } catch (Exception e) {
            throw new ServiceException("AI 批量返回格式异常");
        }
    }

    private String callModel(AiChatModelResolver.Resolved resolved, String prompt, int maxTokens) {
        long start = System.currentTimeMillis();
        try {
            var response = resolved.client().prompt()
                    .user(prompt)
                    .options(resolved.optionsBuilder().maxTokens(maxTokens))
                    .call()
                    .chatResponse();
            usageService.recordChat("bookmark_organize", resolved.modelId(), resolved.modelName(), response, start);
            String out = response == null || response.getResult() == null || response.getResult().getOutput() == null
                    ? null : response.getResult().getOutput().getText();
            if (!StringUtils.hasText(out)) throw new ServiceException("AI 返回为空，请稍后重试");
            return out.strip();
        } catch (ServiceException e) {
            throw e;
        } catch (Exception e) {
            String msg = e.getMessage() == null ? "网络或服务异常" : e.getMessage();
            if (msg.length() > 160) msg = msg.substring(0, 160);
            throw new ServiceException("AI 调用失败：" + msg);
        }
    }

    /** 从模型输出中稳健提取首个 JSON 对象/数组片段（去除 ```json 围栏或前后解释文字） */
    private static String extractJsonBlock(String text, char open, char close) {
        String s = text == null ? "" : text.trim();
        if (s.startsWith("```")) {
            s = s.replaceFirst("^```(?:json|JSON)?\\s*", "").replaceFirst("\\s*```$", "");
        }
        int start = s.indexOf(open);
        int end = s.lastIndexOf(close);
        if (start >= 0 && end > start) return s.substring(start, end + 1);
        return s;
    }

    private List<String> parseTags(Object raw) {
        List<String> out = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        if (raw instanceof List<?> list) {
            for (Object item : list) {
                String t = str(item).replace("#", "").trim();
                if (StringUtils.hasText(t) && t.length() <= 30 && seen.add(t)) out.add(t);
                if (out.size() >= 6) break;
            }
        } else if (raw != null) {
            for (String s : str(raw).split("[,，、;；]+")) {
                String t = s.replace("#", "").trim();
                if (StringUtils.hasText(t) && t.length() <= 30 && seen.add(t)) out.add(t);
                if (out.size() >= 6) break;
            }
        }
        return out;
    }

    private Set<String> splitTags(String raw) {
        Set<String> set = new LinkedHashSet<>();
        if (raw == null) return set;
        for (String s : raw.split("[,，、;；]+")) {
            String t = s.trim();
            if (StringUtils.hasText(t)) set.add(t);
        }
        return set;
    }

    private int nextCategorySort() {
        return categories.findAll().stream()
                .map(c -> c.sort == null ? 0 : c.sort)
                .max(Integer::compareTo)
                .orElse(0) + 1;
    }

    private Integer toInt(Object o) {
        if (o instanceof Number n) return n.intValue();
        try {
            return Integer.parseInt(str(o).trim());
        } catch (Exception e) {
            return null;
        }
    }

    private String displayHost(String url) {
        try {
            String h = URI.create(url).getHost();
            return StringUtils.hasText(h) ? h : url;
        } catch (Exception e) {
            return url;
        }
    }

    private String writeJsonQuietly(Object obj) {
        try {
            return MAPPER.writeValueAsString(obj);
        } catch (Exception e) {
            return "[]";
        }
    }

    private String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }

    private String str(Object o) {
        return o == null ? "" : String.valueOf(o);
    }
}
