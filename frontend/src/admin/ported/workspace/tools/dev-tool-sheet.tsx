import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@/admin/compat/router'
import { Copy, ExternalLink, FileCode2, Loader2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { listDevResource } from '@/admin/pw-api/dev-resource'
import { getDevTemplate, listDevTemplate } from '@/admin/pw-api/dev-template'
import { listEnabledDictData } from '@/admin/pw-api/dict'
import type { DevResource, DevTemplate } from '@/admin/pw-api/types'
import { useWorkspaceStore } from '@/admin/compat/workspace-store'
import { devResourceStatusText, formatDate } from '@/admin/pw-lib/format'
import { Button } from '@/admin/components/ui/button'
import { Input } from '@/admin/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/admin/components/ui/tabs'
import { MarkdownViewer } from '@/admin/components/markdown-viewer'
import { ToolSheet } from './tool-sheet'

const DICT_TYPE = 'ai_tool'

function TemplateRow({ template }: { template: DevTemplate }) {
  const [expanded, setExpanded] = useState(false)
  const detailQuery = useQuery({
    queryKey: ['devTemplateDetail', template.id],
    queryFn: () => getDevTemplate(template.id!),
    enabled: expanded && template.id !== undefined,
  })
  const content = detailQuery.data?.content ?? template.content

  const handleCopy = async () => {
    try {
      let text = content
      if (!text?.trim() && template.id !== undefined) {
        text = (await getDevTemplate(template.id)).content
      }
      if (!text?.trim()) {
        toast.error('该模板还没有内容')
        return
      }
      await navigator.clipboard.writeText(text)
      toast.success('已复制模板内容')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '复制失败')
    }
  }

  return (
    <li className='rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
      <div className='flex items-start gap-2 px-3 py-2'>
        <FileCode2 className='mt-0.5 size-3.5 shrink-0 text-amber-500' />
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-medium text-foreground'>
            {template.title || '未命名模板'}
          </p>
          <p className='mt-0.5 line-clamp-2 text-[11px] leading-5 text-muted-foreground'>
            {template.intro || '暂无介绍'}
          </p>
          <p className='mt-1 font-mono text-[10px] text-muted-foreground'>
            {formatDate(template.createTime)}
          </p>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          <Button
            type='button'
            size='sm'
            onClick={() => void handleCopy()}
            className='h-7 gap-1 bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90'
          >
            <Copy className='size-3' />
            复制
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => setExpanded((value) => !value)}
            className='h-7 px-2.5 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          >
            {expanded ? '收起' : '预览'}
          </Button>
        </div>
      </div>
      {expanded && (
        <div className='mx-3 mb-3 max-h-56 overflow-y-auto rounded-lg border border-border bg-muted p-2 text-xs'>
          {detailQuery.isLoading ? (
            <p className='flex items-center gap-2 text-muted-foreground'>
              <Loader2 className='size-3.5 animate-spin' />
              加载内容...
            </p>
          ) : content?.trim() ? (
            <MarkdownViewer
              content={content}
              className='text-muted-foreground'
            />
          ) : (
            <p className='text-muted-foreground'>该模板暂无正文</p>
          )}
        </div>
      )}
    </li>
  )
}

function ResourceRow({
  resource,
  typeLabel,
}: {
  resource: DevResource
  typeLabel: string
}) {
  const [expanded, setExpanded] = useState(false)
  const isLink = /^https?:\/\//i.test(resource.address ?? '')

  const handleCopy = async () => {
    if (!resource.address?.trim()) {
      toast.error('该资源没有地址')
      return
    }
    try {
      await navigator.clipboard.writeText(resource.address)
      toast.success('已复制地址')
    } catch {
      toast.error('复制失败')
    }
  }

  return (
    <li className='rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none'>
      <div className='flex items-start gap-2 px-3 py-2'>
        <Wrench className='mt-0.5 size-3.5 shrink-0 text-amber-500' />
        <div className='min-w-0 flex-1'>
          <div className='flex items-center gap-1.5'>
            <p className='truncate text-sm font-medium text-foreground'>
              {resource.name || '未命名资源'}
            </p>
            {resource.status === '1' && (
              <span className='shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                {devResourceStatusText[resource.status]}
              </span>
            )}
          </div>
          <p className='mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[10px] text-muted-foreground'>
            {typeLabel && <span>{typeLabel}</span>}
            <span>· {formatDate(resource.createTime)}</span>
          </p>
          {resource.address && (
            <p className='mt-1 truncate font-mono text-[10px] text-muted-foreground'>
              {resource.address}
            </p>
          )}
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          <Button
            type='button'
            size='sm'
            onClick={() => void handleCopy()}
            className='h-7 gap-1 bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90'
          >
            <Copy className='size-3' />
            地址
          </Button>
          <div className='flex items-center gap-0.5'>
            {isLink && (
              <Button
                asChild
                variant='ghost'
                size='sm'
                className='h-7 px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              >
                <a
                  href={resource.address}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <ExternalLink className='size-3' />
                  打开
                </a>
              </Button>
            )}
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={() => setExpanded((value) => !value)}
              className='h-7 px-2 text-[11px] font-normal text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            >
              {expanded ? '收起' : '说明'}
            </Button>
          </div>
        </div>
      </div>
      {expanded && (
        <div className='mx-3 mb-3 rounded-lg border border-border bg-muted p-2 text-xs'>
          {resource.intro?.trim() ? (
            <MarkdownViewer
              content={resource.intro}
              className='text-muted-foreground'
            />
          ) : (
            <p className='text-muted-foreground'>暂无介绍</p>
          )}
        </div>
      )}
    </li>
  )
}

/** 开发模板 / 工具收藏:预览、复制与打开外链,不做完整 CRUD */
export function DevToolSheet() {
  const activeTool = useWorkspaceStore((s) => s.workspace.activeTool)
  const closeTool = useWorkspaceStore((s) => s.workspace.closeTool)
  const [tab, setTab] = useState<'template' | 'resource'>('template')
  const [templateQuery, setTemplateQuery] = useState('')
  const [resourceQuery, setResourceQuery] = useState('')
  const [resourceType, setResourceType] = useState('all')
  const open = activeTool === 'dev'

  const templatesQuery = useQuery({
    queryKey: ['workspaceDevTemplates', templateQuery],
    queryFn: () =>
      listDevTemplate({
        pageNum: 1,
        pageSize: 50,
        status: '0',
        title: templateQuery.trim() || undefined,
      }),
    enabled: open && tab === 'template',
    staleTime: 30 * 1000,
  })
  const resourcesQuery = useQuery({
    queryKey: ['workspaceDevResources', resourceQuery, resourceType],
    queryFn: () =>
      listDevResource({
        pageNum: 1,
        pageSize: 50,
        status: '0',
        name: resourceQuery.trim() || undefined,
        resourceType: resourceType === 'all' ? undefined : resourceType,
      }),
    enabled: open && tab === 'resource',
    staleTime: 30 * 1000,
  })
  const dictQuery = useQuery({
    queryKey: ['dictData', DICT_TYPE],
    queryFn: () => listEnabledDictData(DICT_TYPE),
    staleTime: 60 * 1000,
    enabled: open && tab === 'resource',
  })

  const templates = templatesQuery.data?.rows ?? []
  const resources = resourcesQuery.data?.rows ?? []
  const types = dictQuery.data ?? []
  const typeLabelMap = Object.fromEntries(
    types.map((item) => [
      item.dictValue ?? '',
      item.dictLabel ?? item.dictValue ?? '',
    ])
  )

  return (
    <ToolSheet
      open={open}
      onClose={closeTool}
      title='开发模板 / 工具收藏'
      description='浏览模板与 AI 工具资源；完整维护仍在后台管理'
    >
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as 'template' | 'resource')}
        className='flex min-h-0 flex-1 flex-col gap-0'
      >
        <div className='shrink-0 border-b border-border px-4 py-2'>
          <TabsList className='h-8 w-full'>
            <TabsTrigger value='template' className='text-xs'>
              开发模板
            </TabsTrigger>
            <TabsTrigger value='resource' className='text-xs'>
              工具收藏
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value='template'
          className='mt-0 flex min-h-0 flex-1 flex-col'
        >
          <div className='shrink-0 border-b border-border px-4 py-2'>
            <Input
              value={templateQuery}
              onChange={(event) => setTemplateQuery(event.target.value)}
              placeholder='搜索模板名称'
              className='h-8 text-xs'
              aria-label='搜索开发模板'
            />
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto px-4 py-3'>
            {templatesQuery.isLoading ? (
              <p className='flex items-center gap-2 text-xs text-muted-foreground'>
                <Loader2 className='size-3.5 animate-spin' />
                加载模板...
              </p>
            ) : templates.length === 0 ? (
              <p className='py-8 text-center text-xs text-muted-foreground'>
                没有匹配的模板
              </p>
            ) : (
              <ul className='space-y-1.5'>
                {templates.map((template) => (
                  <TemplateRow key={template.id} template={template} />
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent
          value='resource'
          className='mt-0 flex min-h-0 flex-1 flex-col'
        >
          <div className='shrink-0 space-y-2 border-b border-border px-4 py-2'>
            <Input
              value={resourceQuery}
              onChange={(event) => setResourceQuery(event.target.value)}
              placeholder='搜索资源名称'
              className='h-8 text-xs'
              aria-label='搜索工具资源'
            />
            <Select value={resourceType} onValueChange={setResourceType}>
              <SelectTrigger className='h-8 w-full text-xs'>
                <SelectValue placeholder='全部类型' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>全部类型</SelectItem>
                {types
                  .filter((type) => (type.dictValue ?? '') !== '')
                  .map((type) => (
                    <SelectItem
                      key={type.dictValue}
                      value={type.dictValue ?? ''}
                    >
                      {type.dictLabel ?? type.dictValue}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto px-4 py-3'>
            {resourcesQuery.isLoading ? (
              <p className='flex items-center gap-2 text-xs text-muted-foreground'>
                <Loader2 className='size-3.5 animate-spin' />
                加载资源...
              </p>
            ) : resources.length === 0 ? (
              <p className='py-8 text-center text-xs text-muted-foreground'>
                没有匹配的工具资源
              </p>
            ) : (
              <ul className='space-y-1.5'>
                {resources.map((resource) => (
                  <ResourceRow
                    key={resource.id}
                    resource={resource}
                    typeLabel={
                      typeLabelMap[resource.resourceType ?? ''] ??
                      resource.resourceType ??
                      ''
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className='flex shrink-0 gap-3 border-t border-border px-4 py-2.5 text-xs'>
        <Link
          to='/dev/template'
          className='text-muted-foreground hover:text-foreground'
        >
          管理模板
        </Link>
        <Link
          to='/dev/resource'
          className='text-muted-foreground hover:text-foreground'
        >
          管理工具收藏
        </Link>
      </div>
    </ToolSheet>
  )
}
