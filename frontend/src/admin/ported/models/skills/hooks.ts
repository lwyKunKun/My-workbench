import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addAiSkill,
  changeAiSkillEnabled,
  deleteAiSkill,
  getAiSkill,
  listAiSkills,
  updateAiSkill,
  type AiSkillSaveData,
} from '@/admin/pw-api/ai-skills'

const LIST_KEY = ['aiSkills'] as const

export function useAiSkills() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: listAiSkills,
  })
}

export function useAiSkillDetail(id: number | null, enabled: boolean) {
  return useQuery({
    queryKey: ['aiSkill', id],
    queryFn: () => getAiSkill(id as number),
    enabled: enabled && id != null,
  })
}

function useInvalidateSkills() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: LIST_KEY })
    void queryClient.invalidateQueries({ queryKey: ['aiSkill'] })
  }
}

export function useSaveAiSkill() {
  const invalidate = useInvalidateSkills()
  return useMutation({
    mutationFn: ({ id, data }: { id: number | null; data: AiSkillSaveData }) =>
      id == null ? addAiSkill(data) : updateAiSkill(id, data),
    onSuccess: invalidate,
  })
}

export function useToggleAiSkill() {
  const invalidate = useInvalidateSkills()
  return useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      changeAiSkillEnabled(id, enabled),
    onSuccess: invalidate,
  })
}

export function useDeleteAiSkill() {
  const invalidate = useInvalidateSkills()
  return useMutation({
    mutationFn: (id: number) => deleteAiSkill(id),
    onSuccess: invalidate,
  })
}
