import { useLocation } from 'react-router-dom'
import { PageShell } from '@/admin/components/layout/page-shell'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/admin/components/ui/card'

export default function AdminPlaceholderPage({ title }: { title?: string }) {
  const loc = useLocation()
  return (
    <PageShell
      title={title || '功能建设中'}
      description="该模块页面将在后续里程碑从 personal-work 完整迁入"
    >
      <Card className="border-border bg-card text-card-foreground shadow-sm">
        <CardHeader>
          <CardTitle className="text-base text-card-foreground">路由占位</CardTitle>
          <CardDescription className="text-muted-foreground">
            当前路径{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
              {loc.pathname}
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          后端菜单与权限已就绪；此页为前端占位。已实现的系统/监控功能可从左侧菜单进入。
        </CardContent>
      </Card>
    </PageShell>
  )
}
