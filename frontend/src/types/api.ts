// 后端 API 的类型定义——契约以 wb-api Controller 为准

export interface Scene {
  id: string;
  name: string;
  icon: string;
  category: string;
  duty: string;
  description: string;
  cols: number;
  sortOrder: number;
  skills: string[];
  projectRoot: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Health {
  status: string;
  service: string;
  db: string;
  time: string;
}

/** 场景面板（网格布局单元），configJson 是旧系统面板配置原样保留 */
export interface Panel {
  id: number;
  sceneId: string;
  panelKey: string;
  title: string;
  sub: string;
  type: string;
  col: number | null;
  row: number | null;
  w: number | null;
  h: number | null;
  configJson: string | null;
  sortOrder: number;
}

/** 记忆文件树节点 */
export interface FileNode {
  name: string;
  path: string;   // 相对场景目录
  dir: boolean;
  size: number;   // 文件字节（目录 0）
  children: FileNode[];
}

/** 操作留痕 */
export interface ActLog {
  id: number;
  ts: string;
  sceneId: string;
  userId: number | null;
  actor: string;
  action: string;
  target: string;
  detail: string;
  result: string;
}

/** AI 对话会话 */
export interface ChatSession {
  id: string;
  sceneId: string;
  userId: number | null;
  title: string;
  status: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 对话消息 */
export interface ChatMessage {
  id: number;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

/** 写权限申请（人机共批单据） */
export interface PermissionRequest {
  id: string;
  sessionId: string;
  sceneId: string;
  toolName: string;
  argsJson: string | null;
  relPath: string | null;
  tier: string;          // A / B / C / E / D
  reason: string | null;
  status: string;
  decidedAt: string | null;
  createdAt: string;
}

/** 写痕 */
export interface WriteLog {
  id: number;
  ts: string;
  sceneId: string;
  sessionId: string;
  relPath: string;
  result: string;
  bytes: number | null;
  permissionId: string | null;
}

/** 派单 */
export interface DispatchOrder {
  hash: string;
  topic: string;
  fromScene: string;
  toScene: string;
  kind: string;
  body: string;
  status: string;
  ackConclusion: string | null;
  ackPath: string | null;
  ackedAt: string | null;
  createdAt: string;
}

/** 想法 */
export interface IdeaRound {
  at: number;
  user: string;
  ai: string;
}

export interface Idea {
  id: number;
  userId: number | null;
  text: string;
  tags: string;
  status: string;        // 新想法 / 跟进中 / 已转交 / 放弃
  advice: string;
  adviceAt: string | null;
  rounds: IdeaRound[];
  createdAt: string;
  updatedAt: string;
}

/** 想法库分页 */
export interface IdeaPage {
  rows: Idea[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

/** 体检检查项 */
export interface CheckItem {
  name: string;
  ok: boolean;
  detail: string;
}

/** 评分卡（hard/red/bonus 原样 jsonb） */
export interface Scorecard {
  id: number;
  name: string;
  hardJson: string;
  redJson: string;
  bonusJson: string;
  createdAt: string;
  updatedAt: string;
}

/** 仪表盘统计 */
export interface DashboardStats {
  scenes: number;
  actLogsTotal: number;
  actLogsToday: number;
  pendingPermissions: number;
  openDispatches: number;
  openIdeas: number;
  writesToday: number;
}

/** 设置（key 永不回显明文） */
export interface Settings {
  llm: { model: string; baseUrl: string; apiKey: string; overridden: boolean };
  memoryRoot: string;
}

/** 总览：每场景活跃摘要（驾驶舱角色卡） */
export interface SceneSummary {
  id: string;
  name: string;
  icon: string;
  category: string;
  duty: string;
  memoryFiles: number;
  actsToday: number;
  actsTotal: number;
  lastActiveAt: string;
  lastAction: string;
  state: 'on' | 'idle' | 'off';   // 在岗 / 低频 / 沉睡
  doing: string;                   // §〇 交接第一行 = 角色正在干什么
  openOrders: number;              // 挂向它的开放派单
  sec0Over: boolean;               // §〇 是否超 4KB
}

/** 「现在该做什么」诊断项 */
export interface TodoItem {
  level: 'bad' | 'warn' | 'info';
  what: string;
  how: string;
  gotoScene: string | null;
}

/** 场景待办面板条目（与后台「任务管理」共用 pw_task） */
export interface SceneTask {
  id: number;
  title: string;
  done: boolean;
  priority: string;
  status: string;
  dueTime: string | null;
  completedTime: string | null;
  createTime: string | null;
  /** 来源：scene=场景面板录入，admin=后台任务管理录入 */
  source: 'scene' | 'admin' | string;
}

/** 负载判定 */
export interface GateInfo {
  verdict: 'ok' | 'warn' | 'stop';
  cpu: number;
  mem: number;
  text: string;
}

/** 状态芯片 */
export interface CockpitChip {
  key: string;
  n: number;
  unit: string;
  level: string;
  text: string;
}

/** 总览（驾驶舱） */
export interface OverviewData {
  stats: DashboardStats;
  scenes: SceneSummary[];
  recentActs: ActLog[];
  cockpit: {
    gate: GateInfo;
    chips: CockpitChip[];
    todo: TodoItem[];
    roster: SceneSummary[];
  };
}

/** 项目目录条目（绑定的真实磁盘目录） */
export interface ProjectEntry {
  name: string;
  relPath: string;
  dir: boolean;
  size: number;
  modifiedAt: number;
}

/** 会话工具调用留痕（时间线回放） */
export interface ToolInvocation {
  id: number;
  sessionId: string;
  messageId: number | null;
  toolName: string;
  argsJson: string;
  resultText: string;
  status: string;
  elapsedMs: number;
  createdAt: string;
}

/** 主动型 Agent 运行留痕 */
export interface AgentRun {
  id: number;
  sceneId: string;
  trigger: string;
  task: string;
  status: string;
  resultText: string | null;
  sessionId: string | null;
  errorMsg: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/** 回收站条目（已删场景） */
export interface TrashItem {
  trashName: string;
  sceneId: string;
  deletedAt: number;
}

/** 分类（菜单树的「枝」） */
export interface CategoryInfo {
  id: number | null;
  name: string;
  sortOrder: number;
  sceneCount: number;
  registered: boolean;
}

/** 修改权分档规则 */
export interface TierRule {
  tier: string;
  name: string;
  desc: string;
}

export interface AuthorityRules {
  ruleOwner: string;
  ruleFiles: string[];
  boardPaths: string[];
  tiers: TierRule[];
}

/** 书架：书条目（书条目目录） */
export interface Book {
  path: string;
  title: string;
  author: string;
  status: string;
  totalPage: number;
  currentPage: number;
  startDate: string;
  cover: string;
}

export interface BookshelfData {
  counts: { total: number; reading: number; want: number; done: number };
  groups: { reading: Book[]; want: Book[]; done: Book[]; other: Book[] };
}
