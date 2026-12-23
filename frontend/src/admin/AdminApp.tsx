import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AdminLayout from './layout/AdminLayout'
import AdminLoginPage from './pages/LoginPage'
import AdminPlaceholderPage from './pages/PlaceholderPage'
import UserPage from './pages/system/UserPage'
import MenuPage from './pages/system/MenuPage'
import DictPage from './pages/system/DictPage'
import NoticePage from './pages/system/NoticePage'
import OperLogPage from './pages/monitor/OperLogPage'
import LoginLogPage from './pages/monitor/LoginLogPage'
import StoragePage from './pages/system/StoragePage'
import OssPage from './pages/system/OssPage'
import ServerPage from './pages/monitor/ServerPage'
import CachePage from './pages/monitor/CachePage'
import DbPage from './pages/monitor/DbPage'
import JobPage from './pages/monitor/JobPage'
import FlashNotePage from './pages/m4/FlashNotePage'
import GraphPlanPage from './pages/m4/GraphPlanPage'
import GraphListPage from './pages/m4/GraphListPage'
import GraphCanvasPage from './pages/m4/GraphCanvasPage'
import MindMapPage from './pages/m4/MindMapPage'
import MindMapEditor from './pages/m4/MindMapEditor'
import ImageWorkbenchPage from './pages/m4/ImageWorkbenchPage'
import ImageGalleryPage from './pages/m4/ImageGalleryPage'
import VaultPage from './pages/m4/VaultPage'
import GitHubRepoPage from './pages/m4/GitHubRepoPage'
import TaskPage from './pages/m4/TaskPage'
import KbSpacePage from './pages/kb/KbSpacePage'
import KbDocumentPage from './pages/kb/KbDocumentPage'
import KbChatPage from './pages/kb/KbChatPage'
import AiLibraryPage from './pages/models/AiLibraryPage'
import AiFeaturePage from './pages/models/AiFeaturePage'
import AiSkillPage from './pages/models/AiSkillPage'
import DevTemplatePage from './pages/dev/DevTemplatePage'
import DevResourcePage from './pages/dev/DevResourcePage'
import PromptCategoryPage from './pages/prompt/PromptCategoryPage'
import PromptInfoPage from './pages/prompt/PromptInfoPage'
import './styles/admin.css'

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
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

/** 管理后台 —— UI 对齐 personal-work / shadcn-admin。 */
export default function AdminApp() {
  useEffect(() => {
    document.documentElement.classList.remove('dark')
  }, [])

  return (
    <AdminErrorBoundary>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminPlaceholderPage title="控制台" />} />
            <Route path="flash/flash" element={<FlashNotePage />} />
            <Route path="flash/note" element={<FlashNotePage />} />
            <Route path="notes/flash" element={<FlashNotePage />} />
            <Route path="notes/note" element={<FlashNotePage />} />
            <Route path="mind/graph" element={<GraphListPage />} />
            <Route path="mind/graph/:graphId" element={<GraphCanvasPage />} />
            <Route path="mind/plan" element={<GraphPlanPage />} />
            <Route path="mind/mindmap" element={<MindMapPage />} />
            <Route path="mind/mindmap/editor" element={<MindMapEditor />} />
            <Route path="imagegen" element={<ImageWorkbenchPage />} />
            <Route path="imagegen/gallery" element={<ImageGalleryPage />} />
            <Route path="security/vault" element={<VaultPage />} />
            <Route path="vault" element={<VaultPage />} />
            <Route path="github/repo" element={<GitHubRepoPage />} />
            <Route path="task/list" element={<TaskPage />} />
            <Route path="task" element={<TaskPage />} />
            <Route path="kb/space" element={<KbSpacePage />} />
            <Route path="kb/document" element={<KbDocumentPage />} />
            <Route path="kb/chat" element={<KbChatPage />} />
            <Route path="models/library" element={<AiLibraryPage />} />
            <Route path="models/features" element={<AiFeaturePage />} />
            <Route path="models/skills" element={<AiSkillPage />} />
            <Route path="dev/template" element={<DevTemplatePage />} />
            <Route path="dev/resource" element={<DevResourcePage />} />
            <Route path="prompt/category" element={<PromptCategoryPage />} />
            <Route path="prompt/info" element={<PromptInfoPage />} />
            <Route path="system/user" element={<UserPage />} />
            <Route path="system/menu" element={<MenuPage />} />
            <Route path="system/dict" element={<DictPage />} />
            <Route path="system/notice" element={<NoticePage />} />
            <Route path="system/storage" element={<StoragePage />} />
            <Route path="system/oss" element={<OssPage />} />
            <Route path="monitor/log/operlog" element={<OperLogPage />} />
            <Route path="monitor/operlog" element={<OperLogPage />} />
            <Route path="monitor/log/logininfor" element={<LoginLogPage />} />
            <Route path="monitor/logininfor" element={<LoginLogPage />} />
            <Route path="monitor/server" element={<ServerPage />} />
            <Route path="monitor/cache" element={<CachePage />} />
            <Route path="monitor/db" element={<DbPage />} />
            <Route path="monitor/job" element={<JobPage />} />
            <Route path="tool/job" element={<JobPage />} />
            <Route path="*" element={<AdminPlaceholderPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
    </AdminErrorBoundary>
  )
}
