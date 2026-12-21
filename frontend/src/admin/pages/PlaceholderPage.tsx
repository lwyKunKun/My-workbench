import { useLocation } from 'react-router-dom'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/admin/components/ui/card'

export default function AdminPlaceholderPage({ title }: { title?: string }) {
  const loc = useLocation()
  return (
    <PageShell title={title || '功能建设中'} description="该模块页面将在后续里程碑从 personal-work 完整迁入">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">路由占位</CardTitle>
          <CardDescription>
            当前路径 <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{loc.pathname}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          后端菜单与权限已就绪；此页为前端占位。已实现的系统/监控功能可从左侧菜单进入。
        </CardContent>
      </Card>
    </PageShell>
  )
}
