import { useQuery } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { getDevResource } from '@/admin/pw-api/dev-resource'
import { listEnabledDictData } from '@/admin/pw-api/dict'
import { devResourceStatusText, formatDate } from '@/admin/pw-lib/format'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/admin/components/ui/card'
import { Skeleton } from '@/admin/components/ui/skeleton'
import { PageShell } from '@/admin/components/layout/page-shell'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'

interface DevResourceDetailProps {
  /** 路由参数:资源 ID(非法值视为不存在) */
  id: number
}

/** 类型字典标识(与列表页共用缓存) */
const DICT_TYPE = 'ai_tool'

/** 单条字段展示 */
function InfoItem({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className='grid gap-1 sm:grid-cols-[88px_1fr] sm:gap-4'>
      <span className='text-sm text-muted-foreground'>{label}</span>
      <span className='min-w-0 text-sm break-words'>{children}</span>
    </div>
  )
}

/** 加载骨架(卡片结构占位) */
function DetailSkeleton() {
  return (
    <div className='flex w-full flex-col gap-4'>
      <Card>
        <CardHeader>
          <Skeleton className='h-5 w-20' />
        </CardHeader>
        <CardContent className='grid gap-4 sm:grid-cols-2'>
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className='flex items-center gap-4'>
              <Skeleton className='h-4 w-14' />
              <Skeleton className='h-4 max-w-60 flex-1' />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className='h-5 w-12' />
        </CardHeader>
        <CardContent className='space-y-3'>
          <Skeleton className='h-4 w-full' />
          <Skeleton className='h-4 w-4/5' />
          <Skeleton className='h-4 w-3/5' />
        </CardContent>
      </Card>
    </div>
  )
}

/**
 * 工具收藏详情页:介绍字段按 Markdown 渲染(GFM)
 */
export function DevResourceDetail({ id }: DevResourceDetailProps) {
  const validId = Number.isInteger(id) && id > 0

  const {
    data: detail,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['devResource', id],
    queryFn: () => getDevResource(id),
    enabled: validId,
  })

  // 类型字典(与列表页共用缓存)
  const { data: dictData } = useQuery({
    queryKey: ['dictData', DICT_TYPE],
    queryFn: () => listEnabledDictData(DICT_TYPE),
    staleTime: 60 * 1000,
  })
  const typeLabel =
    dictData?.find((d) => d.dictValue === detail?.resourceType)?.dictLabel ??
    detail?.resourceType ??
    '-'

  const isUrl = /^https?:\/\//i.test(detail?.address ?? '')

  return (
    <PageShell
      title='工具收藏详情'
      description={detail?.name}
      actions={
        <Button variant='outline' asChild>
          <Link to='/dev/resource'>
            <ArrowLeft />
            返回列表
          </Link>
        </Button>
      }
    >
      <div className='mx-auto flex w-full max-w-4xl flex-col gap-4'>
        {isLoading ? (
          <DetailSkeleton />
        ) : isError || !validId || !detail ? (
          <div className='flex flex-col items-center gap-3 py-16 text-muted-foreground'>
            <span>
              {isError
                ? `加载失败:${error?.message ?? '未知错误'}`
                : '资源不存在或已被删除'}
            </span>
            <Button variant='outline' size='sm' asChild>
              <Link to='/dev/resource'>返回列表</Link>
            </Button>
          </div>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>基本信息</CardTitle>
              </CardHeader>
              <CardContent className='grid gap-4 sm:grid-cols-2'>
                <InfoItem label='名称'>{detail.name ?? '-'}</InfoItem>
                <InfoItem label='类型'>
                  <Badge variant='secondary'>{typeLabel}</Badge>
                </InfoItem>
                <InfoItem label='地址'>
                  {isUrl ? (
                    <a
                      href={detail.address}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex max-w-full items-center gap-1 break-all text-primary hover:underline'
                    >
                      <span className='min-w-0 break-all'>
                        {detail.address}
                      </span>
                      <ExternalLink className='size-3.5 shrink-0 text-muted-foreground' />
                    </a>
                  ) : (
                    <span className='font-mono'>{detail.address ?? '-'}</span>
                  )}
                </InfoItem>
                <InfoItem label='状态'>
                  <Badge
                    variant='outline'
                    className={
                      detail.status === '1'
                        ? 'text-muted-foreground'
                        : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    {devResourceStatusText[detail.status ?? '0']}
                  </Badge>
                </InfoItem>
                <InfoItem label='排序'>{detail.sort ?? '-'}</InfoItem>
                <InfoItem label='创建人'>{detail.createBy || '-'}</InfoItem>
                <InfoItem label='创建时间'>
                  {formatDate(detail.createTime)}
                </InfoItem>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>介绍</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.intro ? (
                  <MarkdownViewer content={detail.intro} />
                ) : (
                  <span className='text-sm text-muted-foreground'>-</span>
                )}
              </CardContent>
            </Card>

            {detail.remark && (
              <Card>
                <CardHeader>
                  <CardTitle>备注</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className='text-sm leading-6 break-words whitespace-pre-wrap'>
                    {detail.remark}
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </PageShell>
  )
}
