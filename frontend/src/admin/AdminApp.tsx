import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from '@/admin/context/theme-provider'
import { FontProvider } from '@/admin/context/font-provider'
import { ApiError } from '@/admin/pw-api/client'
import { handleServerError } from '@/admin/pw-lib/handle-server-error'
import AdminLayout from './layout/AdminLayout'
import AdminLoginPage from './pages/LoginPage'
import AdminPlaceholderPage from './pages/PlaceholderPage'
import MindMapEditor from './pages/m4/MindMapEditor'
import GraphCanvasPage from './pages/m4/GraphCanvasPage'
import { KnowledgeGraphCanvasPage } from '@/admin/ported/knowledge-graph/canvas-page'

// ---- friend 1:1 移植页面 ----
import { Dashboard } from '@/admin/ported/dashboard'
import { UserManagement } from '@/admin/ported/system/user'
import { MenuManagement } from '@/admin/ported/system/menu'
import { DictManagement } from '@/admin/ported/dict'
import { NoticeManagement } from '@/admin/ported/system/notice'
import { OssManagement } from '@/admin/ported/system/oss'
import { StorageManagement } from '@/admin/ported/system/storage'
import { OperLogManagement } from '@/admin/ported/system/log/operlog'
import { LogininforManagement } from '@/admin/ported/system/log/logininfor'
import { ServerMonitor } from '@/admin/ported/monitor/server'
import { CacheMonitor } from '@/admin/ported/monitor/cache'
import { DbMonitor } from '@/admin/ported/monitor/db'
import { JobManagement } from '@/admin/ported/monitor/job'
import { JobLogManagement } from '@/admin/ported/monitor/joblog'
import { PromptCategoryManagement } from '@/admin/ported/prompt/category'
import { PromptManagement } from '@/admin/ported/prompt/info'
import { DevTemplateManagement } from '@/admin/ported/dev/template'
import { DevResourceManagement } from '@/admin/ported/dev/resource'
import { DevResourceDetail } from '@/admin/ported/dev/resource/detail'
import { KbSpaceManagement } from '@/admin/ported/kb/space'
import { KbDocumentManagement } from '@/admin/ported/kb/document'
import { WorkspaceChat } from '@/admin/ported/kb/chat'
import { FlashNotesPage } from '@/admin/ported/flash'
import type {
  NotesSearch,
  NotesSearchChangeOptions,
} from '@/admin/ported/notes/types'
import { VaultPage } from '@/admin/ported/vault'
import { MindMapManagement } from '@/admin/ported/mindmap'
import { MindMapWorkspace } from '@/admin/ported/mindmap/viewer'
import { KnowledgeGraphListPage } from '@/admin/ported/knowledge-graph'
import { GraphPlanPage } from '@/admin/ported/knowledge-graph/plan'
import { GitHubRepoManagement } from '@/admin/ported/github'
import { GitHubRepoWorkspace } from '@/admin/ported/github/viewer'
import { AiModelLibrary } from '@/admin/ported/models/library'
import { AiFeatureModels } from '@/admin/ported/models/features'
import { AiSkillsPage } from '@/admin/ported/models/skills'
import { TaskManagement } from '@/admin/ported/tasks'
import { TasksWorkspace } from '@/admin/ported/tasks/workspace'
import { TodayPage } from '@/admin/ported/today'
import { Settings } from '@/admin/ported/settings'
import { SettingsProfile } from '@/admin/ported/settings/profile'
import { PropertyFeesPage } from '@/admin/ported/life/property-fees'
import { ReadingPage } from '@/admin/ported/life/reading'
import { ReadingManagePage } from '@/admin/ported/life/reading/manage'
import { BookmarksPage } from '@/admin/ported/bookmarks'
import { BookmarkManagePage } from '@/admin/ported/bookmarks/manage'
import { WikiPage } from '@/admin/ported/knowledge/wiki'
import { StockLayout } from '@/admin/ported/stock/layout'
import { StockFullDataPage } from '@/admin/ported/stock/full-data'
import { StockArchivePage } from '@/admin/ported/stock/archive'
import { SettingsAppearance } from '@/admin/ported/settings/appearance'
import { SettingsNotifications } from '@/admin/ported/settings/notifications'
import { SettingsDisplay } from '@/admin/ported/settings/display'
import { UnauthorizedError } from '@/admin/ported/errors/unauthorized-error'
import { ForbiddenError } from '@/admin/ported/errors/forbidden'
import { NotFoundError } from '@/admin/ported/errors/not-found-error'
import { GeneralError } from '@/admin/ported/errors/general-error'
import { MaintenanceError } from '@/admin/ported/errors/maintenance-error'
import { useParams, useQueryState, useNavigate } from '@/admin/compat/router'
import './styles/admin.css'

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError) return false
        return failureCount < 1
      },
      refetchOnWindowFocus: false,
      staleTime: 10_000,
    },
    mutations: { onError: handleServerError },
  },
})

class AdminErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[admin]', error, info)
  }
  render() {
    if (this.state.error) {
      return (
        <div className="admin-root min-h-svh p-8 font-sans text-sm text-red-700">
          <h1 className="mb-2 text-lg font-semibold">管理后台渲染出错</h1>
          <pre className="whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 p-4">
            {this.state.error.message}
          </pre>
        </div>
      )
    }
    return this.props.children
  }
}

/** 笔记页：URL 查询参数 ↔ FlashNotesPage 双向绑定（对齐 friend /notes 路由） */
function NotesRoute() {
  const search = useQueryState()
  const navigate = useNavigate()
  const normalizedSearch: NotesSearch = {
    view: search.view as NotesSearch['view'],
    collection:
      typeof search.collection === 'number' ? search.collection : undefined,
    note: typeof search.note === 'number' ? search.note : undefined,
    edit:
      search.edit === true ||
      search.edit === 1 ||
      search.edit === '1' ||
      search.edit === 'true'
        ? true
        : undefined,
  }
  const handleSearchChange = (
    next: NotesSearch,
    options?: NotesSearchChangeOptions
  ) => {
    navigate({ to: '/notes', search: { ...next }, replace: options?.replace })
  }
  return (
    <FlashNotesPage
      mode='notes'
      notesSearch={normalizedSearch}
      onNotesSearchChange={handleSearchChange}
    />
  )
}

/** 工作台首页（`/`）= 对话工作台；管理后台首页（/admin）= 控制台 */
function AdminHomeRoute() {
  return <WorkspaceChat />
}

/** 控制台（服务器与运行状态总览） */
function AdminHomeDashboard() {
  return <Dashboard />
}

/** 旧前缀路径整段搬家：/admin/stock/data/:code → /astock/data/:code 等 */
function MovePrefix({ from, to }: { from: string; to: string }) {
  const { pathname, search } = useLocation()
  return <Navigate to={to + pathname.slice(from.length) + search} replace />
}


/** 任务管理：?id= 直开编辑 */
function TaskRoute() {
  const id = useQueryState().id
  return (
    <TaskManagement
      initialEditId={typeof id === 'number' ? id : undefined}
    />
  )
}

/** GitHub 项目库：?id= 直开编辑 */
function GitHubRoute() {
  const id = useQueryState().id
  return (
    <GitHubRepoManagement
      initialEditId={typeof id === 'number' ? id : undefined}
    />
  )
}

/** 图谱规划：?sessionId= 恢复会话 */
function GraphPlanRoute() {
  const sessionId = useQueryState().sessionId
  return (
    <GraphPlanPage
      sessionId={typeof sessionId === 'number' ? sessionId : undefined}
    />
  )
}

/** 开发资源详情：/admin/dev/resource/:id */
function DevResourceDetailRoute() {
  const params = useParams<{ id: string }>()
  return <DevResourceDetail id={Number(params.id)} />
}

/** 知识图谱卡片跳转画布：/admin/knowledge-graph/:graphId */
function KnowledgeGraphCanvasRoute() {
  const params = useParams<{ graphId: string }>()
  return <KnowledgeGraphCanvasPage graphId={Number(params.graphId)} />
}

/** 管理后台 —— UI 对齐 personal-work / shadcn-admin（右侧内容区 1:1 复刻）。 */
export default function AdminApp() {
  return (
    <AdminErrorBoundary>
      <ThemeProvider>
        <FontProvider>
        <QueryClientProvider client={qc}>
          <BrowserRouter>
            <Routes>
              <Route path="/admin/login" element={<AdminLoginPage />} />
              {/* 错误页（顶层全屏布局，不经 AdminLayout） */}
              <Route path="/admin/401" element={<UnauthorizedError />} />
              <Route path="/admin/403" element={<ForbiddenError />} />
              <Route path="/admin/404" element={<NotFoundError />} />
              <Route path="/admin/500" element={<GeneralError />} />
              <Route path="/admin/503" element={<MaintenanceError />} />

              {/* ============ 工作台（根路径，日常使用） ============ */}
              <Route element={<AdminLayout />}>
                <Route path="/" element={<AdminHomeRoute />} />
                <Route path="/today" element={<TodayPage />} />
                <Route path="/tasks" element={<TasksWorkspace />} />
                <Route path="/settings" element={<Settings />}>
                  <Route index element={<SettingsProfile />} />
                  <Route path="appearance" element={<SettingsAppearance />} />
                  <Route
                    path="notifications"
                    element={<SettingsNotifications />}
                  />
                  <Route path="display" element={<SettingsDisplay />} />
                </Route>
                {/* 生活 / 知识工作台 */}
                <Route path="/property-fees" element={<PropertyFeesPage />} />
                <Route path="/reading" element={<ReadingPage />} />
                <Route path="/bookmarks" element={<BookmarksPage />} />
                <Route path="/knowledge/wiki" element={<WikiPage />} />
                <Route path="/repos" element={<GitHubRepoWorkspace />} />
                {/* A股数据看板（stock 是后端 API 前缀，页面用 /astock 避让） */}
                <Route path="/astock" element={<StockLayout />}>
                  <Route index element={null} />
                  <Route path="data" element={<StockFullDataPage />} />
                  <Route path="data/:code" element={<StockFullDataPage />} />
                  <Route path="report" element={<Navigate to="/astock/data" replace />} />
                  <Route path="report/:code" element={<Navigate to="/astock/data" replace />} />
                  <Route path="archive" element={<StockArchivePage />} />
                </Route>
                <Route path="/notes/flash" element={<FlashNotesPage mode='flash' />} />
                <Route path="/notes" element={<NotesRoute />} />
                <Route path="/mindmaps" element={<MindMapWorkspace />} />
              </Route>

              {/* ============ 管理后台（/admin，系统配置与监控） ============ */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminHomeDashboard />} />
                {/* 旧工作台路径搬家重定向 */}
                <Route path="today" element={<Navigate to="/today" replace />} />
                <Route path="tasks" element={<Navigate to="/tasks" replace />} />
                <Route path="settings" element={<Navigate to="/settings" replace />} />
                <Route path="settings/*" element={<Navigate to="/settings" replace />} />
                <Route path="notes/flash" element={<Navigate to="/notes/flash" replace />} />
                <Route path="notes/note" element={<Navigate to="/notes" replace />} />
                <Route path="flash/flash" element={<Navigate to="/notes/flash" replace />} />
                <Route path="flash/note" element={<Navigate to="/notes" replace />} />
                <Route path="mindmaps" element={<Navigate to="/mindmaps" replace />} />
                <Route path="mind/graph" element={<KnowledgeGraphListPage />} />
                <Route path="mind/graph/:graphId" element={<GraphCanvasPage />} />
                <Route path="mind/plan" element={<GraphPlanRoute />} />
                <Route path="mind/mindmap" element={<MindMapManagement />} />
                <Route path="mind/mindmap/editor" element={<MindMapEditor />} />
                <Route path="repos" element={<Navigate to="/repos" replace />} />
                <Route path="knowledge/wiki" element={<Navigate to="/knowledge/wiki" replace />} />
                <Route path="knowledge-graph/:graphId" element={<KnowledgeGraphCanvasRoute />} />
                <Route path="security/vault" element={<VaultPage />} />
                <Route path="vault" element={<Navigate to="/admin/security/vault" replace />} />
                <Route path="life/property-fees" element={<Navigate to="/property-fees" replace />} />
                <Route path="life/reading" element={<Navigate to="/reading" replace />} />
                <Route path="bookmarks" element={<Navigate to="/bookmarks" replace />} />
                <Route path="stock" element={<Navigate to="/astock" replace />} />
                <Route path="stock/data" element={<Navigate to="/astock/data" replace />} />
                <Route path="stock/data/:code" element={<MovePrefix from="/admin/stock/data" to="/astock/data" />} />
                <Route path="stock/report" element={<Navigate to="/astock/data" replace />} />
                <Route path="stock/report/:code" element={<Navigate to="/astock/data" replace />} />
                <Route path="stock/archive" element={<Navigate to="/astock/archive" replace />} />
                {/* 管理页 */}
                <Route path="reading/manage" element={<ReadingManagePage />} />
                <Route path="bookmark/manage" element={<BookmarkManagePage />} />
                <Route path="github/repo" element={<GitHubRoute />} />
                <Route path="task/list" element={<TaskRoute />} />
                <Route path="task" element={<TaskRoute />} />
                <Route path="kb/space" element={<KbSpaceManagement />} />
                <Route path="kb/document" element={<KbDocumentManagement />} />
                {/* 知识问答归工作台（/），旧路径重定向 */}
                <Route path="kb/chat" element={<Navigate to="/" replace />} />
                <Route path="models/library" element={<AiModelLibrary />} />
                <Route path="models/features" element={<AiFeatureModels />} />
                <Route path="models/skills" element={<AiSkillsPage />} />
                <Route path="dev/template" element={<DevTemplateManagement />} />
                <Route path="dev/resource" element={<DevResourceManagement />} />
                <Route path="dev/resource/:id" element={<DevResourceDetailRoute />} />
                <Route path="prompt/category" element={<PromptCategoryManagement />} />
                <Route path="prompt/info" element={<PromptManagement />} />
                <Route path="system/user" element={<UserManagement />} />
                <Route path="system/menu" element={<MenuManagement />} />
                <Route path="system/dict" element={<DictManagement />} />
                <Route path="system/notice" element={<NoticeManagement />} />
                <Route path="system/storage" element={<StorageManagement />} />
                <Route path="system/oss" element={<OssManagement />} />
                <Route path="monitor/log/operlog" element={<OperLogManagement />} />
                <Route path="monitor/operlog" element={<OperLogManagement />} />
                <Route path="monitor/log/logininfor" element={<LogininforManagement />} />
                <Route path="monitor/logininfor" element={<LogininforManagement />} />
                <Route path="monitor/server" element={<ServerMonitor />} />
                <Route path="monitor/cache" element={<CacheMonitor />} />
                <Route path="monitor/db" element={<DbMonitor />} />
                <Route path="monitor/jobLog" element={<JobLogManagement />} />
                <Route path="monitor/job" element={<JobManagement />} />
                <Route path="tool/job" element={<JobManagement />} />
                <Route path="*" element={<AdminPlaceholderPage />} />
              </Route>
              <Route path="/security/vault" element={<Navigate to="/admin/security/vault" replace />} />
              <Route path="/mind/graph" element={<Navigate to="/admin/mind/graph" replace />} />
              <Route path="/mind/plan" element={<Navigate to="/admin/mind/plan" replace />} />
              <Route path="/mind/mindmap/editor" element={<Navigate to="/admin/mind/mindmap/editor" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </QueryClientProvider>
        </FontProvider>
      </ThemeProvider>
    </AdminErrorBoundary>
  )
}
