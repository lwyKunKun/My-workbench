import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { AiSkillSummary } from '@/admin/pw-api/ai-skills'
import { Badge } from '@/admin/components/ui/badge'
import { Button } from '@/admin/components/ui/button'
import { Switch } from '@/admin/components/ui/switch'
import { ConfirmDialog } from '@/admin/components/confirm-dialog'
import { PageShell } from '@/admin/components/layout/page-shell'
import { SkillSheet } from './components/skill-sheet'
import { useAiSkills, useDeleteAiSkill, useToggleAiSkill } from './hooks'

function formatTime(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('zh-CN', { hour12: false })
}

/**
 * AI Skills 管理:数据库维护主对话自动触发与功能按钮读取的 Skill,
 * 启停/修改后下一次请求立即生效。
 */
export function AiSkillsPage() {
  const skillsQuery = useAiSkills()
  const toggleMutation = useToggleAiSkill()
  const deleteMutation = useDeleteAiSkill()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AiSkillSummary | null>(null)

  const skills = skillsQuery.data ?? []

  const openCreate = () => {
    setEditingId(null)
    setSheetOpen(true)
  }
  const openEdit = (id: number) => {
    setEditingId(id)
    setSheetOpen(true)
  }

  return (
    <PageShell
      title='AI Skills'
      description='维护主对话自动触发与功能按钮读取的 Skill；正文可在后台在线编辑'
      contentClassName='max-w-5xl'
      actions={
        <Button onClick={openCreate}>
          <Plus />
          新增 Skill
        </Button>
      }
    >
      <p className='text-xs leading-5 text-muted-foreground'>
        开启「允许主对话自动触发」的 Skill 只把名称和描述注入 System
        Prompt，模型判断命中后调用 load_skill
        获取正文，无需用户手动选模式（依赖当前对话模型的 Tool Calling
        能力）。关闭自动触发的 Skill
        仅供对应功能按钮按固定名称读取正文，不进入主对话目录。保存、启停或删除后立即刷新内存缓存，无需重启后端。
      </p>

      {skillsQuery.isLoading ? (
        <div className='flex h-32 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
          加载中…
        </div>
      ) : skillsQuery.isError ? (
        <div className='flex h-32 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground'>
          Skill 列表加载失败，请稍后重试
        </div>
      ) : skills.length === 0 ? (
        <div className='flex h-32 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-sm text-muted-foreground'>
          还没有 Skill，点击右上角「新增 Skill」创建
        </div>
      ) : (
        <div className='divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]'>
          {skills.map((skill) => {
            const toggling =
              toggleMutation.isPending &&
              toggleMutation.variables?.id === skill.id
            return (
              <div
                key={skill.id}
                className='flex items-start gap-3 px-4 py-4 md:items-center'
              >
                <div className='min-w-0 flex-1 space-y-1.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='truncate font-mono text-sm font-medium'>
                      {skill.name}
                    </span>
                    <Badge
                      variant='outline'
                      className={
                        skill.enabled
                          ? 'rounded-full border-emerald-200 px-1.5 py-0 text-[10px] font-normal text-emerald-700'
                          : 'rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                      }
                    >
                      {skill.enabled ? '已启用' : '已停用'}
                    </Badge>
                    <Badge
                      variant='outline'
                      className='rounded-full px-1.5 py-0 text-[10px] font-normal text-muted-foreground'
                    >
                      {skill.autoTrigger ? '主对话自动触发' : '仅按钮调用'}
                    </Badge>
                    <span className='text-[11px] text-muted-foreground'>
                      排序 {skill.sortOrder ?? 0}
                    </span>
                  </div>
                  <p className='line-clamp-2 text-sm leading-5 text-muted-foreground'>
                    {skill.description}
                  </p>
                  <p className='text-[11px] text-muted-foreground/80'>
                    最近更新 {formatTime(skill.updateTime)}
                  </p>
                </div>

                <div className='flex shrink-0 items-center gap-1'>
                  <Switch
                    checked={skill.enabled}
                    disabled={toggling}
                    aria-label={skill.enabled ? '停用 Skill' : '启用 Skill'}
                    onCheckedChange={(enabled) =>
                      toggleMutation.mutate(
                        { id: skill.id, enabled },
                        {
                          onSuccess: () =>
                            toast.success(
                              enabled ? 'Skill 已启用' : 'Skill 已停用'
                            ),
                        }
                      )
                    }
                  />
                  <Button
                    variant='ghost'
                    size='icon'
                    title='编辑'
                    onClick={() => openEdit(skill.id)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant='ghost'
                    size='icon'
                    title='删除'
                    className='text-muted-foreground hover:text-destructive'
                    onClick={() => setDeleteTarget(skill)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <SkillSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        skillId={editingId}
      />

      <ConfirmDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title='删除 Skill'
        desc={
          deleteTarget
            ? `确定删除 Skill「${deleteTarget.name}」吗？删除后无法恢复；若为按钮专用 Skill，对应功能将回退代码内置规则。`
            : ''
        }
        confirmText='删除'
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (!deleteTarget) return
          deleteMutation.mutate(deleteTarget.id, {
            onSuccess: () => {
              toast.success('Skill 已删除')
              setDeleteTarget(null)
            },
          })
        }}
      />
    </PageShell>
  )
}
