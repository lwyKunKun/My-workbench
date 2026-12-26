import {
  BookText,
  CircleDot,
  Database,
  FileCode2,
  FileText,
  FolderGit2,
  FolderTree,
  Image as ImageIcon,
  KeyRound,
  ListTodo,
  ListTree,
  LogIn,
  MessageSquare,
  Monitor,
  Network,
  Plug,
  ScrollText,
  Server,
  Settings,
  Sparkles,
  Timer,
  Upload,
  User,
  Wrench,
} from 'lucide-react'

/**
 * 若依菜单 icon 名 → lucide 图标映射(未识别的用 CircleDot 兜底)
 */
const iconMap: Record<string, React.ElementType> = {
  system: Settings,
  user: User,
  'tree-table': ListTree,
  log: ScrollText,
  logininfor: LogIn,
  form: FileText,
  upload: Upload,
  message: MessageSquare,
  monitor: Monitor,
  server: Server,
  redis: Database,
  database: Database,
  tool: Wrench,
  job: Timer,
  prompt: Sparkles,
  category: FolderTree,
  dict: BookText,
  dev: FileCode2,
  'file-code': FileCode2,
  plug: Plug,
  key: KeyRound,
  keyround: KeyRound,
  mindmap: Network,
  network: Network,
  github: FolderGit2,
  image: ImageIcon,
  task: ListTodo,
}

export function getIcon(name?: string): React.ElementType {
  return (name && iconMap[name]) || CircleDot
}
