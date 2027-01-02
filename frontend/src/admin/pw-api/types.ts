/**
 * personal-work 后端实体与响应类型
 * 与 personal-work-common / personal-work-system 的 Java 域模型一一对应
 */

// ---------- 通用 ----------

export interface PageParams {
  pageNum?: number
  pageSize?: number
}

/** 通用状态: 0=正常 1=停用 */
export type NormalDisable = '0' | '1'

// ---------- 认证 ----------

export interface LoginBody {
  username: string
  password: string
  captchaId: string
  /** tianai 点选轨迹 JSON 字符串 */
  captchaCode: string
}

export interface CaptchaImage {
  captchaId: string
  type: string
  backgroundImage: string
  backgroundImageWidth: number
  backgroundImageHeight: number
  /** 提示图:按点击顺序绘制的待点汉字(base64) */
  templateImage: string
  templateImageWidth: number
  templateImageHeight: number
}

export interface LoginUser {
  userId: number
  username: string
  nickname: string
  loginIp?: string
  loginTime?: string
}

export interface GetInfoResult {
  user: LoginUser
  permissions: string[]
}

/** GET /getRouters 返回的菜单路由树 */
export interface RouterVo {
  name: string
  path: string
  hidden?: boolean
  redirect?: string
  component?: string
  query?: string
  alwaysShow?: boolean | null
  meta?: {
    title?: string
    icon?: string
    noCache?: boolean
    link?: string | null
  }
  children?: RouterVo[]
}

// ---------- 用户 ----------

export interface SysUser {
  userId?: number
  userName?: string
  nickName?: string
  email?: string
  phonenumber?: string
  /** 0=男 1=女 2=未知 */
  sex?: '0' | '1' | '2'
  avatar?: string
  password?: string
  status?: NormalDisable
  remark?: string
}

export interface UserVo {
  userId: number
  userName: string
  nickName: string
  email?: string
  phonenumber?: string
  sex?: '0' | '1' | '2'
  avatar?: string
  status?: NormalDisable
  remark?: string
  createTime?: string
}

export interface UserListParams extends PageParams {
  userName?: string
  phonenumber?: string
  status?: string
}

// ---------- 菜单 ----------

/** M=目录 C=菜单 F=按钮 */
export type MenuType = 'M' | 'C' | 'F'

export interface SysMenu {
  menuId?: number
  menuName?: string
  parentId?: number
  orderNum?: number
  path?: string
  component?: string
  query?: string
  routeName?: string
  /** 0=是外链 1=否 */
  isFrame?: number
  /** 0=缓存 1=不缓存 */
  isCache?: number
  menuType?: MenuType
  /** 0=显示 1=隐藏 */
  visible?: NormalDisable
  status?: NormalDisable
  perms?: string
  icon?: string
  children?: SysMenu[]
}

export interface TreeSelect {
  id: number
  label: string
  children?: TreeSelect[]
}

// ---------- 通知公告 ----------

export interface SysNotice {
  noticeId?: number
  noticeTitle?: string
  /** 1=通知 2=公告 */
  noticeType?: '1' | '2'
  noticeContent?: string
  status?: NormalDisable
  createBy?: string
  createTime?: string
  remark?: string
}

export interface NoticeListParams extends PageParams {
  noticeTitle?: string
  noticeType?: string
  createBy?: string
}

// ---------- 文件(OSS) ----------

export interface OssVo {
  ossId: number
  fileName: string
  originalName: string
  fileSuffix?: string
  url: string
  /** local=本地直链 public=公共读直链 presign=预签名(有过期时间) */
  urlType?: string
  storageName?: string
  bucket?: string
  size?: number
  contentType?: string
  createTime?: string
}

export interface OssListParams extends PageParams {
  originalName?: string
  fileSuffix?: string
  storageName?: string
  /** 按对象键前缀过滤，如 物业费/（场景化归档视图用） */
  fileNamePrefix?: string
}

// ---------- 定时任务 ----------

export interface SysJob {
  jobId?: number
  jobName?: string
  jobGroup?: string
  invokeTarget?: string
  cronExpression?: string
  /** 1=立即执行 2=执行一次 3=放弃 */
  misfirePolicy?: '1' | '2' | '3'
  /** 0=允许 1=禁止 */
  concurrent?: '0' | '1'
  /** 0=正常 1=暂停 */
  status?: NormalDisable
  remark?: string
}

export interface JobListParams extends PageParams {
  jobName?: string
  jobGroup?: string
  status?: string
}

export interface SysJobLog {
  jobLogId: number
  jobName?: string
  jobGroup?: string
  invokeTarget?: string
  jobMessage?: string
  /** 0=成功 1=失败 */
  status?: NormalDisable
  exceptionInfo?: string
  startTime?: string
  stopTime?: string
}

export interface JobLogListParams extends PageParams {
  jobName?: string
  jobGroup?: string
  status?: string
}

// ---------- 登录日志 ----------

export interface SysLogininfor {
  infoId: number
  userName?: string
  ipaddr?: string
  browser?: string
  os?: string
  /** 0=成功 1=失败 */
  status?: NormalDisable
  msg?: string
  loginTime?: string
}

export interface LogininforListParams extends PageParams {
  userName?: string
  ipaddr?: string
  status?: string
}

// ---------- 操作日志 ----------

export interface SysOperLog {
  operId: number
  title?: string
  /** INSERT / UPDATE / DELETE / EXPORT ... */
  businessType?: string
  method?: string
  requestMethod?: string
  operatorType?: string
  operName?: string
  operUrl?: string
  operIp?: string
  operParam?: string
  jsonResult?: string
  /** 0=正常 1=异常 */
  status?: NormalDisable
  errorMsg?: string
  /** 毫秒 */
  costTime?: number
  operTime?: string
}

export interface OperLogListParams extends PageParams {
  title?: string
  operName?: string
  businessType?: string
  status?: string
}

// ---------- 服务监控 (GET /monitor/server) ----------

export interface ServerInfo {
  cpu: {
    cpuNum?: number
    total?: number
    sys?: number
    used?: number
    wait?: number
    free?: number
  }
  mem: {
    total?: string
    used?: string
    free?: string
    usageRate?: number
  }
  jvm: {
    total?: string
    max?: string
    used?: string
    free?: string
    maxFree?: string
    usageRate?: number
    javaVersion?: string
    javaHome?: string
    startTime?: number
    runDuration?: string
  }
  sys: {
    osName?: string
    osArch?: string
    computerName?: string
    computerIp?: string
    computerManufacturer?: string
    computerModel?: string
  }
  files: Array<{
    dirName?: string
    scope?: string
    fsDesc?: string
    sysTypeName?: string
    typeName?: string
    total?: string
    free?: string
    used?: string
    usageRate?: number
  }>
}

// ---------- 缓存监控 ----------

export interface CacheInfoResult {
  info: Record<string, string>
  dbSize: number
}

// ---------- 数据库监控 (GET /monitor/db) ----------

export interface DbInfo {
  pool: {
    poolName?: string
    jdbcUrl?: string
    maximumPoolSize?: number
    minimumIdle?: number
    connectionTimeoutMs?: number
    idleTimeoutMs?: number
    activeConnections?: number
    idleConnections?: number
    totalConnections?: number
    threadsAwaitingConnection?: number
  }
  server: {
    version?: string
    database?: string
    databaseSizeBytes?: number
    connections?: number
    instanceConnections?: number
    maxConnections?: number
  }
  activity: Array<{ state?: string; count?: number }>
}

// ---------- WebSocket 站内信推送 ----------

export interface WsWelcomeMessage {
  type: 'welcome'
  msg: string
  online: number
}

export interface WsNoticeMessage {
  type: 'notice'
  title: string
  noticeType: '1' | '2'
  content?: string
  time: string
  /** 来源 id(任务提醒 = pw_task_reminder.id,用于与启动注水去重) */
  sourceId?: number
}

// ---------- 提示词 ----------

/** 提示词类型: text文本 image图像 video视频 code代码 */
export type PromptType = 'text' | 'image' | 'video' | 'code'

/** 提示词来源: original原创 collected收集 */
export type PromptSource = 'original' | 'collected'

export interface PromptCategory {
  id?: number
  name?: string
  /** 图标名(前端 icon-map 映射) */
  icon?: string
  description?: string
  sort?: number
  status?: NormalDisable
  remark?: string
  createBy?: string
  createTime?: string
}

export interface PromptImage {
  id?: number
  promptId?: number
  /** 对应 sys_oss.ossId */
  ossId?: number
  imageUrl?: string
  imageName?: string
  sort?: number
  createTime?: string
}

export interface PromptLink {
  id?: number
  promptId?: number
  title?: string
  url?: string
  description?: string
  sort?: number
  createTime?: string
}

export interface PromptInfo {
  id?: number
  title?: string
  description?: string
  content?: string
  negativeContent?: string
  categoryId?: number
  /** 列表回填的分类名(非表字段) */
  categoryName?: string
  promptType?: PromptType
  source?: PromptSource
  /** 0=私有 1=公开 */
  isPublic?: NormalDisable
  status?: NormalDisable
  sort?: number
  usageCount?: number
  remark?: string
  createBy?: string
  createTime?: string
  /** 编辑回显/提交的关联数据(非表字段) */
  images?: PromptImage[]
  links?: PromptLink[]
}

export interface PromptListParams extends PageParams {
  title?: string
  categoryId?: number
  promptType?: string
  status?: string
  isPublic?: string
}

export interface PromptCategoryListParams {
  name?: string
  status?: string
}

// ---------- 字典管理 ----------

export interface SysDictType {
  id?: number
  dictName?: string
  /** 字典类型标识(唯一,如 sys_user_sex) */
  dictType?: string
  sort?: number
  status?: NormalDisable
  remark?: string
  createBy?: string
  createTime?: string
}

export interface SysDictData {
  id?: number
  /** 所属字典类型标识 */
  dictType?: string
  /** 数据标签(展示用) */
  dictLabel?: string
  /** 数据值(提交用) */
  dictValue?: string
  sort?: number
  status?: NormalDisable
  remark?: string
  createBy?: string
  createTime?: string
}

export interface SysDictTypeListParams extends PageParams {
  dictName?: string
  dictType?: string
  status?: string
}

export interface SysDictDataListParams extends PageParams {
  dictType?: string
  dictLabel?: string
  dictValue?: string
  status?: string
}

// ---------- 开发模板 ----------

export interface DevTemplate {
  id?: number
  /** 文件名称 */
  title?: string
  /** 介绍 */
  intro?: string
  /** 详情(Markdown) */
  content?: string
  status?: NormalDisable
  sort?: number
  remark?: string
  createBy?: string
  createTime?: string
}

export interface DevTemplateListParams extends PageParams {
  title?: string
  status?: string
}

// ---------- 工具收藏 ----------

export interface DevResource {
  id?: number
  /** 名称 */
  name?: string
  /** 类型(字典 ai_tool 的 dict_value) */
  resourceType?: string
  /** 介绍(Markdown 格式) */
  intro?: string
  /** 地址(仓库/链接/命令均可) */
  address?: string
  status?: NormalDisable
  sort?: number
  remark?: string
  createBy?: string
  createTime?: string
}

export interface DevResourceListParams extends PageParams {
  name?: string
  resourceType?: string
  status?: string
}

// ---------- 知识库 ----------

/** 摄取状态: pending待摄取 processing摄取中 completed完成 failed失败 */
export type KbIngestStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface KbSpace {
  id?: number
  name?: string
  description?: string
  /** Embedding 模型快照(服务端配置决定,前端只读) */
  embeddingModel?: string
  /** 向量维度快照 */
  dimension?: number
  chunkSize?: number
  chunkOverlap?: number
  topK?: number
  status?: NormalDisable
  /** 内部空间标记(0普通 1闪念笔记 2思维导图) */
  internal?: string
  remark?: string
  createBy?: string
  createTime?: string
}

export interface KbSpaceListParams extends PageParams {
  name?: string
  status?: string
}

export interface KbDocument {
  id?: number
  spaceId?: number
  ossId?: number
  fileName?: string
  fileType?: string
  fileSize?: number
  fileHash?: string
  chunkCount?: number
  status?: NormalDisable
  ingestStatus?: KbIngestStatus
  /** 来源：wiki_sync=Wiki 主目录同步 / raw_sync=raw 原文同步 / upload=手动上传 */
  sourceType?: string
  /** Wiki 相对路径（用于按路径回读重建索引） */
  sourcePath?: string
  errorMsg?: string
  remark?: string
  createBy?: string
  createTime?: string
}

export interface KbDocumentListParams extends PageParams {
  spaceId?: number
  fileName?: string
  ingestStatus?: string
  status?: string
}

export type KbUploadResultType = 'ACCEPTED' | 'DUPLICATE' | 'NAME_CONFLICT'

/** 上传结果:DUPLICATE=同内容已存在,NAME_CONFLICT=同名不同内容待确认覆盖 */
export interface KbUploadResult {
  result: KbUploadResultType
  documentId?: number
  message?: string
}

/** 摄取队列观测快照(来自 /kb/document/queue-status) */
export interface KbIngestQueueStatus {
  pending: number
  processing: number
  completed: number
  failed: number
  /** 进程内正在执行的文档数 */
  running: number
}

/** 文档切片预览(来自 vector_store,按 chunk_no 数值序) */
export interface KbChunk {
  id: string
  chunkNo: string
  sectionPath: string
  documentTitle: string
  content: string
}

/** 检索评测报告(来自 /kb/eval/run) */
export interface KbEvalReport {
  caseCount: number
  hitCount: number
  hitRate: number
  mrr: number
  recallRate: number
  costMs: number
  cases: KbEvalCaseResult[]
}

export interface KbEvalCaseResult {
  question: string
  expectTitles: string[]
  hit: boolean
  /** 首个命中排名(0=未命中) */
  firstHitRank: number
  mrr: number
  recall: number
  hits: KbEvalHitDetail[]
}

export interface KbEvalHitDetail {
  documentTitle: string
  chunkNo: string
  sectionPath: string
  score: number
  hitSemantic: boolean
  hitKeyword: boolean
}

export interface KbChatHistory {
  role: 'user' | 'assistant'
  content: string
}

export interface KbCitation {
  documentId?: string
  documentTitle?: string
  /** 文件名（Wiki 同步 = 相对路径） */
  fileName?: string
  /** Wiki 同步来源标记：存在即可跳转个人 Wiki 浏览（值为相对路径） */
  wikiPath?: string
  /** 多 Wiki 根 code */
  wikiRootCode?: string
  sectionPath?: string
  chunkNo?: string
  content?: string
  score?: number
  hitSemantic?: boolean
  hitKeyword?: boolean
  /** 来源类型(kb知识库 flash闪念/笔记 mindmap思维导图) */
  sourceType?: string
}

// ---------- 闪念/笔记 ----------

export type FlashNoteType = 'FLASH' | 'NOTE'

export type FlashNoteSource = 'manual' | 'chat' | 'merge'

/** 入库摄取状态缓存(空串=未开启入库) */
export type FlashRagStatus = 'pending' | 'processing' | 'completed' | 'failed' | ''

export interface FlashNote {
  id?: number
  content: string
  title?: string
  noteType?: FlashNoteType
  /** 逗号分隔 */
  tags?: string
  pinned?: NormalDisable
  kbSpaceId?: number
  kbDocumentId?: number
  ragSync?: NormalDisable
  ragStatus?: FlashRagStatus
  ragError?: string
  source?: FlashNoteSource
  sourceRef?: string
  /** JSON: url -> {title,description} */
  linkPreviews?: string
  remark?: string
  createBy?: string
  createTime?: string
  updateTime?: string
  /** 详情接口返回:引用当前笔记的来源笔记 */
  backlinks?: NoteBacklink[]
}

export interface NoteBacklink {
  id: number
  title?: string
  updateTime?: string
}

/** 笔记轻量搜索项(双链/图谱关联/专栏添加共用) */
export interface NoteOption {
  id: number
  title?: string
  updateTime?: string
  /** 正文去 Markdown 后的摘要(列表/选择器展示) */
  excerpt?: string
  /** 逗号分隔标签 */
  tags?: string
}

/** 双链目标解析结果(最新标题 / 是否失效) */
export interface NoteRef {
  id: number
  exists: boolean
  title?: string | null
}

// ---------- 笔记专栏合集 ----------

export interface NoteCollectionSummary {
  id: number
  title: string
  description: string
  coverColor: string
  sortOrder: number
  chapterCount: number
  createTime?: string
  updateTime?: string
}

export interface NoteCollectionChapter {
  itemId: number
  noteId: number
  chapterTitle?: string | null
  noteTitle?: string | null
  sortOrder: number
  noteUpdateTime?: string
  createTime?: string
}

export interface NoteCollectionDetail {
  id: number
  title: string
  description: string
  coverColor: string
  sortOrder: number
  createTime?: string
  updateTime?: string
  chapters: NoteCollectionChapter[]
}

export interface NoteCollectionSavePayload {
  title: string
  description?: string
  coverColor?: string
}

export interface FlashNoteListParams extends PageParams {
  noteType?: string
  pinned?: string
  tag?: string
  keyword?: string
}

export interface FlashMergeDraft {
  title: string
  content: string
}

export interface LinkPreviewData {
  url: string
  title?: string
  description?: string
}

// ---------- 思维导图 ----------

export interface MindMap {
  id?: number
  title: string
  summary?: string
  /** 逗号分隔 */
  tags?: string
  /** mind.getData() 导出的 JSON;列表接口不返回 */
  mapData?: string
  nodeCount?: number
  syncRag?: NormalDisable
  kbSpaceId?: number
  kbDocumentId?: number
  ragStatus?: FlashRagStatus
  ragError?: string
  sortOrder?: number
  remark?: string
  createBy?: string
  createTime?: string
  updateTime?: string
}

export interface MindMapListParams extends PageParams {
  tag?: string
  keyword?: string
}

// ---------- GitHub 项目库 ----------

export interface GitHubRepo {
  id?: number
  owner?: string
  repoName?: string
  repoUrl: string
  title: string
  description?: string
  language?: string
  stars?: number
  /** 逗号分隔(topics 或手动维护) */
  tags?: string
  /** README.md 原文;列表接口不返回 */
  readmeContent?: string
  syncRag?: NormalDisable
  kbSpaceId?: number
  kbDocumentId?: number
  ragStatus?: FlashRagStatus
  ragError?: string
  /** 是否纳入作者更新自动巡检（'1'/'0'） */
  watchEnabled?: string
  /** 订阅事件类型，逗号分隔（commit,release） */
  watchEvents?: string
  baselineDone?: string
  lastCommitSha?: string
  lastCommitMessage?: string
  lastCommitAt?: string | null
  lastCommitUrl?: string
  lastReleaseTag?: string
  lastReleaseName?: string
  lastReleaseUrl?: string
  sortOrder?: number
  remark?: string
  createBy?: string
  createTime?: string
  updateTime?: string
}

export interface GitHubRepoListParams extends PageParams {
  tag?: string
  language?: string
  keyword?: string
}

export interface GitHubRepoPreview {
  owner?: string
  repoName?: string
  repoUrl?: string
  title?: string
  description?: string
  language?: string
  stars?: number
  tags?: string
  readmeContent?: string
}

// ---------- 对象存储配置 ----------

export interface StorageConfig {
  storageId?: number
  /** 存储名称(唯一,Nacos 密钥的键;创建后不可修改) */
  storageName: string
  /** 当前仅 s3 */
  provider?: string
  endpoint: string
  region?: string
  bucketName: string
  /** true=公共读直链 false=预签名 URL */
  publicRead?: boolean
  presignExpireMinutes?: number
  /** MinIO/RustFS 常用 path-style */
  pathStyle?: boolean
  /** 反代/CDN 访问前缀(直接拼 /{objectKey}) */
  publicBaseUrl?: string
  objectPrefix?: string
  /** 是否当前启用 */
  active?: boolean
  accessKey?: string
  /** 仅写入用;保存后不再回显 */
  secretKey?: string
  /** 数据库中是否已配置 Secret Key */
  hasSecret?: boolean
  remark?: string
  createTime?: string
  updateTime?: string
}

export interface ActiveStorage {
  /** db=后台条目 nacos-legacy=Nacos 旧版单存储 none=未配置 */
  source: 'db' | 'nacos-legacy' | 'none'
  name?: string
  endpoint?: string
  bucketName?: string
  publicRead?: boolean
  pathStyle?: boolean
  publicBaseUrl?: string
  presignExpireMinutes?: number
  /** 未配置时的原因 */
  message?: string
}

export interface StorageTestResult {
  success: boolean
  message?: string
  latencyMs?: number
}

// ---------- 任务待办 ----------

export type TaskStatus = '0' | '1' | '2'
export type TaskPriority = '0' | '1' | '2'

export interface Task {
  id?: number
  /** 所属用户 id(服务端填充) */
  userId?: number
  title: string
  /** 任务备注(Markdown) */
  content?: string
  status?: TaskStatus
  priority?: TaskPriority
  /** 截止时间 ISO 字符串 */
  dueTime?: string | null
  /** 提醒时间 ISO 字符串(可空,不设则不提醒) */
  remindTime?: string | null
  remindSent?: string
  completedTime?: string
  /** 关联业务类型(预留:chat/note/document 等) */
  relType?: string
  relId?: number
  tags?: string
  remark?: string
  createTime?: string
  updateTime?: string
}

export interface TaskListParams extends PageParams {
  status?: TaskStatus
  priority?: TaskPriority
  keyword?: string
  /** today=今日(含逾期) overdue=逾期;均只看未完成 */
  scope?: 'today' | 'overdue'
}

export interface TaskReminder {
  id?: number
  taskId?: number
  userId?: number
  title?: string
  content?: string
  readFlag?: '0' | '1'
  readTime?: string
  createTime?: string
}

export interface TaskReminderListParams extends PageParams {
  readFlag?: '0' | '1'
}


