import type { Panel } from '../../types/api';
import ActLogPanel from './ActLogPanel';
import AuthorityPanel from './AuthorityPanel';
import BookshelfPanel from './BookshelfPanel';
import ChatPanel from './ChatPanel';
import IndexmapPanel from './IndexmapPanel';
import DashboardPanel from './DashboardPanel';
import DispatchPanel from './DispatchPanel';
import FileTreePanel from './FileTreePanel';
import HealthPanel from './HealthPanel';
import IdeasPanel from './IdeasPanel';
import MarkdownPanel from './MarkdownPanel';
import PlaceholderPanel from './PlaceholderPanel';
import ProjectPanel from './ProjectPanel';
import ProjectInfoPanel from './ProjectInfoPanel';
import ScorecardPanel from './ScorecardPanel';
import TodoPanel from './TodoPanel';
import SettingsPanel from './SettingsPanel';

/**
 * 面板注册表——type → 渲染器（对齐旧系统 PANELS.* 的机制）。
 * expanded：场景网格 ▲ 展开时传入（Chat 进三栏沉浸）。
 */
export function PanelRenderer({
  panel, sceneId, expanded = false,
}: {
  panel: Panel;
  sceneId: string;
  expanded?: boolean;
}) {
  switch (panel.type) {
    case 'identity':
      return <MarkdownPanel sceneId={sceneId} fileName="身份卡.md" />;
    case 'memory':
      // 项目信息按 ## 小节拆成 tab 卡片（§〇 当前交接 / §一 场景清单 / §二 资产路径…）
      return <ProjectInfoPanel sceneId={sceneId} />;
    case 'indexmap':
      // 排版对齐旧工作台：文件名 + 路径 + 大小的等宽列表（来自记忆目录树）
      return <IndexmapPanel sceneId={sceneId} />;
    case 'file':
      return <FileTreePanel sceneId={sceneId} />;
    case 'project':
      // 项目目录（场景绑定的真实磁盘目录）：浏览/新建/上传/预览
      return <ProjectPanel sceneId={sceneId} />;
    case 'bookshelf':
      // 书架（阅读场景）：书条目目录
      return <BookshelfPanel />;
    case 'harness':
      // 旧系统 AI 面板位 → 自建 ChatPanel；展开时三栏沉浸
      return <ChatPanel sceneId={sceneId} immersive={expanded} />;
    case 'dispatch':
      return <DispatchPanel sceneId={sceneId} />;
    case 'todo':
      // 待办板（命令场景）：共享待办板 _待办.md 的 checkbox 列表
      return <TodoPanel />;
    case 'authority':
      // 修改权分档：五档规则表 + 写痕审计
      return <AuthorityPanel />;
    case 'ideas':
      return <IdeasPanel />;
    case 'actlog':
      return <ActLogPanel sceneId={sceneId} />;
    case 'health':
      return <HealthPanel sceneId={sceneId} />;
    case 'scorecard':
      return <ScorecardPanel />;
    case 'dashboard':
      return <DashboardPanel />;
    case 'settings':
      return <SettingsPanel />;
    default:
      return <PlaceholderPanel type={panel.type} title={panel.title} />;
  }
}
