import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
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
import { ImageGenWorkspace } from '@/admin/ported/imagegen'
import { ImageGenGallery } from '@/admin/ported/imagegen/gallery'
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

/** /admin 索引 = 对话工作台（对齐 personal-work 默认入口）；控制台挪至 /admin/dashboard */
function AdminHomeRoute() {
  return <WorkspaceChat />
}

/** 控制台（服务器与运行状态总览） */
function AdminHomeDashboard() {
  return <Dashboard />
}

/** AI 绘画工作台：支持画廊「做同款/设为参考图」跨页回填查询参数 */
function ImageGenRoute() {
  const search = useQueryState()
  const initial = {
    prompt: typeof search.prompt === 'string' ? search.prompt : undefined,
    size: typeof search.size === 'string' ? search.size : undefined,
    modelId: typeof search.modelId === 'number' ? search.modelId : undefined,
    refKey: typeof search.refKey === 'string' ? search.refKey : undefined,
    setRefKey: typeof search.setRefKey === 'string' ? search.setRefKey : undefined,
  }
  return <ImageGenWorkspace initial={initial} />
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
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminHomeRoute />} />
                <Route path="dashboard" element={<AdminHomeDashboard />} />
                <Route path="today" element={<TodayPage />} />
                <Route path="tasks" element={<TasksWorkspace />} />
                <Route path="settings" element={<Settings />}>
                  <Route index element={<SettingsProfile />} />
                  <Route path="appearance" element={<SettingsAppearance />} />
                  <Route
                    path="notifications"
                    element={<SettingsNotifications />}
                  />
                  <Route path="display" element={<SettingsDisplay />} />
                </Route>
                {/* 生活 / 知识工作台（场景内容迁入） */}
                <Route path="life/property-fees" element={<PropertyFeesPage />} />
                <Route path="life/reading" element={<ReadingPage />} />
                <Route path="reading/manage" element={<ReadingManagePage />} />
                <Route path="bookmarks" element={<BookmarksPage />} />
                <Route path="bookmark/manage" element={<BookmarkManagePage />} />
                <Route path="knowledge/wiki" element={<WikiPage />} />
                {/* 股票工作台（a-stock-data-desktop 能力移植）：/stock 自动改道全维度数据 */}
                <Route path="stock" element={<StockLayout />}>
                  <Route index element={null} />
                  <Route path="data" element={<StockFullDataPage />} />
                  <Route path="data/:code" element={<StockFullDataPage />} />
                  <Route path="report" element={<Navigate to="/admin/stock/data" replace />} />
                  <Route path="report/:code" element={<Navigate to="/admin/stock/data" replace />} />
                  <Route path="archive" element={<StockArchivePage />} />
                </Route>
                <Route path="notes/flash" element={<FlashNotesPage mode='flash' />} />
                <Route path="notes/note" element={<NotesRoute />} />
                <Route path="flash/flash" element={<FlashNotesPage mode='flash' />} />
                <Route path="flash/note" element={<NotesRoute />} />
                <Route path="mind/graph" element={<KnowledgeGraphListPage />} />
                <Route path="mind/graph/:graphId" element={<GraphCanvasPage />} />
                <Route path="mind/plan" element={<GraphPlanRoute />} />
                <Route path="mind/mindmap" element={<MindMapManagement />} />
                <Route path="mindmaps" element={<MindMapWorkspace />} />
                <Route path="mind/mindmap/editor" element={<MindMapEditor />} />
                <Route path="imagegen" element={<ImageGenRoute />} />
                <Route path="imagegen/studio" element={<ImageGenRoute />} />
                <Route path="imagegen/gallery" element={<ImageGenGallery />} />
                <Route path="knowledge-graph/:graphId" element={<KnowledgeGraphCanvasRoute />} />
                <Route path="security/vault" element={<VaultPage />} />
                <Route path="vault" element={<VaultPage />} />
                <Route path="github/repo" element={<GitHubRoute />} />
                <Route path="repos" element={<GitHubRepoWorkspace />} />
                <Route path="task/list" element={<TaskRoute />} />
                <Route path="task" element={<TaskRoute />} />
                <Route path="kb/space" element={<KbSpaceManagement />} />
                <Route path="kb/document" element={<KbDocumentManagement />} />
                <Route path="kb/chat" element={<WorkspaceChat />} />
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
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </BrowserRouter>
        </QueryClientProvider>
        </FontProvider>
      </ThemeProvider>
    </AdminErrorBoundary>
  )
}
