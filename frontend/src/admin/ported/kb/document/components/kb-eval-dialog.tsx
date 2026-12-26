import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Loader2, Play } from 'lucide-react'
import { toast } from 'sonner'
import { listKbSpaces, runKbEval } from '@/admin/pw-api/kb'
import type { KbEvalReport } from '@/admin/pw-api/types'
import { cn } from '@/admin/pw-lib/utils'
import { Button } from '@/admin/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/admin/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table'

interface KbEvalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const statItems = [
  { key: 'hitRate', label: '命中率' },
  { key: 'mrr', label: 'MRR' },
  { key: 'recallRate', label: '召回率' },
] as const

/**
 * 检索评测:对选定空间跑一遍评测集(resources/eval/kb-eval-set.json),
 * 返回 hit@K / MRR / 期望标题召回率与逐题命中明细,用于 RRF 权重与阈值调参。
 */
export function KbEvalDialog({ open, onOpenChange }: KbEvalDialogProps) {
  const [spaceId, setSpaceId] = useState<number | null>(null)
  const spacesQuery = useQuery({
    queryKey: ['kbSpaces', 'options'],
    queryFn: () => listKbSpaces({ pageNum: 1, pageSize: 100, status: '0' }),
    staleTime: 60 * 1000,
  })
  const spaces = spacesQuery.data?.rows ?? []
  // 默认选中第一个可用空间(派生值,避免在 effect 中 setState)
  const effectiveSpaceId = spaceId ?? spaces[0]?.id

  const runMutation = useMutation({
    mutationFn: (spaceId: number) => runKbEval(spaceId),
    onSuccess: (report) => {
      toast.success(
        `评测完成:${report.caseCount} 题,命中 ${report.hitCount} 题`
      )
    },
  })
  const report: KbEvalReport | undefined = runMutation.data

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-[860px]'>
        <DialogHeader>
          <DialogTitle>检索评测</DialogTitle>
          <DialogDescription>
            逐题运行混合检索并按评测集(文档标题期望)统计
            hit@K、MRR 与召回率;评测会消耗 embedding
            调用,建议语料准备好再运行。
          </DialogDescription>
        </DialogHeader>

        <div className='flex items-center gap-2'>
          <Select
            value={effectiveSpaceId ? String(effectiveSpaceId) : ''}
            onValueChange={(v) => setSpaceId(Number(v))}
            disabled={runMutation.isPending}
          >
            <SelectTrigger className='w-56'>
              <SelectValue placeholder='选择空间' />
            </SelectTrigger>
            <SelectContent>
              {spaces.length === 0 ? (
                <SelectItem value='none' disabled>
                  暂无可用空间
                </SelectItem>
              ) : (
                spaces.map((space) => (
                  <SelectItem key={space.id} value={String(space.id)}>
                    {space.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button
            onClick={() => effectiveSpaceId && runMutation.mutate(effectiveSpaceId)}
            disabled={!effectiveSpaceId || runMutation.isPending}
          >
            {runMutation.isPending ? (
              <Loader2 className='animate-spin' />
            ) : (
              <Play />
            )}
            {runMutation.isPending ? '评测中…' : '运行评测'}
          </Button>
          {report && (
            <span className='text-xs text-muted-foreground'>
              共 {report.caseCount} 题 · {report.costMs}ms
            </span>
          )}
        </div>

        {report && (
          <div className='flex flex-wrap items-center gap-2'>
            {statItems.map((item) => (
              <span
                key={item.key}
                className='rounded-lg border border-border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground'
              >
                {item.label}{' '}
                <span className='font-mono font-medium text-foreground'>
                  {((report[item.key] as number) * 100).toFixed(1)}%
                </span>
              </span>
            ))}
            <span className='rounded-lg border border-border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground'>
              命中{' '}
              <span className='font-mono font-medium text-foreground'>
                {report.hitCount}/{report.caseCount}
              </span>
            </span>
          </div>
        )}

        {report && (
          <div className='rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>评测问题</TableHead>
                  <TableHead className='w-40'>期望文档</TableHead>
                  <TableHead className='w-24'>结果</TableHead>
                  <TableHead className='w-16'>MRR</TableHead>
                  <TableHead className='w-16'>召回</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.cases.map((item) => (
                  <TableRow key={item.question}>
                    <TableCell className='max-w-[300px]'>
                      <p className='truncate'>{item.question}</p>
                      {item.hits[0] && (
                        <p className='mt-0.5 truncate text-[11px] text-muted-foreground'>
                          首条:{item.hits[0].documentTitle || '(无标题)'} ·
                          分数 {item.hits[0].score.toFixed(4)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className='max-w-[160px] truncate text-xs text-muted-foreground'>
                      {item.expectTitles.length > 0
                        ? item.expectTitles.join(' / ')
                        : '未配置'}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'text-xs font-medium',
                          item.hit
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        )}
                      >
                        {item.hit ? `命中 #${item.firstHitRank}` : '未命中'}
                      </span>
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {item.mrr.toFixed(3)}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {(item.recall * 100).toFixed(0)}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
