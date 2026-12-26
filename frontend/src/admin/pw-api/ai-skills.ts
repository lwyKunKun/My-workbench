import { request } from '@/admin/pw-api/client'

export interface AiSkillSummary {
  id: number
  name: string
  description: string
  enabled: boolean
  /** 是否参与主对话自动触发目录；关闭后仅供功能按钮按名称读取 */
  autoTrigger: boolean
  sortOrder: number
  createTime?: string
  updateTime?: string
}

export interface AiSkillDetail extends AiSkillSummary {
  content: string
}

export interface AiSkillSaveData {
  name: string
  description: string
  content: string
  enabled: boolean
  autoTrigger: boolean
  sortOrder: number
}

export function listAiSkills() {
  return request<AiSkillSummary[]>({
    url: '/ai/skill/list',
    method: 'get',
  })
}

export function getAiSkill(id: number) {
  return request<AiSkillDetail>({
    url: `/ai/skill/${id}`,
    method: 'get',
  })
}

export function addAiSkill(data: AiSkillSaveData) {
  return request<AiSkillDetail>({
    url: '/ai/skill',
    method: 'post',
    data,
  })
}

export function updateAiSkill(id: number, data: AiSkillSaveData) {
  return request<AiSkillDetail>({
    url: `/ai/skill/${id}`,
    method: 'put',
    data,
  })
}

export function changeAiSkillEnabled(id: number, enabled: boolean) {
  return request<void>({
    url: `/ai/skill/${id}/enabled`,
    method: 'put',
    params: { enabled },
  })
}

export function deleteAiSkill(id: number) {
  return request<void>({
    url: `/ai/skill/${id}`,
    method: 'delete',
  })
}
