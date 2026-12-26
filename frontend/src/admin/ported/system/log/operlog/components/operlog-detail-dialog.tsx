import type { SysOperLog } from '@/admin/pw-api/types'
import { businessTypeText, formatDate } from '@/admin/pw-lib/format'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/admin/components/ui/dialog'
import { ScrollArea } from '@/admin/components/ui/scroll-area'
import { Separator } from '@/admin/components/ui/separator'

/** JSON 字符串尽量格式化,失败则原样返回 */
function prettyJson(raw?: string): string {
  if (!raw) return '-'
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className='grid grid-cols-[6rem_1fr] gap-2 py-1 text-sm'>
      <span className='font-medium text-muted-foreground'>{label}</span>
      <span className='break-all'>{children}</span>
    </div>
  )
}

export function OperLogDetailDialog({
  open,
  onOpenChange,
  log,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  log: SysOperLog | null
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85svh] sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>操作日志详情</DialogTitle>
          <DialogDescription>
            {log
              ? `${log.title} · ${businessTypeText[log.businessType ?? 'OTHER']}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {log && (
          <ScrollArea className='max-h-[60svh] pr-3'>
            <div>
              <Field label='操作模块'>{log.title}</Field>
              <Field label='操作类型'>
                {businessTypeText[log.businessType ?? 'OTHER'] ??
                  log.businessType}
              </Field>
              <Field label='操作人员'>{log.operName}</Field>
              <Field label='操作 IP'>
                <span className='font-mono text-xs'>{log.operIp}</span>
              </Field>
              <Field label='请求地址'>
                <span className='font-mono text-xs'>{log.method}</span>
              </Field>
              <Field label='请求方式'>{log.requestMethod}</Field>
              <Field label='耗时'>
                {log.costTime !== undefined ? `${log.costTime} ms` : '-'}
              </Field>
              <Field label='操作时间'>{formatDate(log.operTime)}</Field>
              <Field label='状态'>
                {log.status === '0' ? (
                  <span className='rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400'>
                    正常
                  </span>
                ) : (
                  <span className='text-destructive'>异常</span>
                )}
              </Field>
              {log.errorMsg && (
                <Field label='错误信息'>
                  <span className='font-mono text-xs text-destructive'>
                    {log.errorMsg}
                  </span>
                </Field>
              )}
              <Separator className='my-3' />
              <div className='mb-1 text-sm font-medium'>请求参数</div>
              <pre className='rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
                {prettyJson(log.operParam)}
              </pre>
              <div className='mt-3 mb-1 text-sm font-medium'>返回结果</div>
              <pre className='rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
                {prettyJson(log.jsonResult)}
              </pre>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  )
}
