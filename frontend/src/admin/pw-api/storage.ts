import type {
  ActiveStorage,
  StorageConfig,
  StorageTestResult,
} from '@/admin/pw-api/types'
import { request } from '@/admin/pw-api/client'

export async function listStorage(): Promise<StorageConfig[]> {
  const rows = await request<StorageConfig[]>({
    url: '/system/storage/list',
    method: 'get',
  })
  // 后端 VO 用 isActive,friend 类型用 active
  return (rows ?? []).map((r) => {
    const { isActive, ...rest } = r as StorageConfig & { isActive?: boolean }
    return { ...rest, active: rest.active ?? isActive } as StorageConfig
  })
}

export async function getActiveStorage() {
  // 后端 active VO 字段与 friend ActiveStorage 有差异，这里归一化
  const raw = await request<Record<string, unknown>>({
    url: '/system/storage/active',
    method: 'get',
  })
  if (!raw || raw.configured !== true) {
    return {
      source: 'none',
      message:
        (raw?.message as string | undefined) ?? '未配置对象存储',
    } as ActiveStorage
  }
  return {
    source: 'db',
    name: raw.storageName as string,
    endpoint: raw.endpoint as string,
    bucketName: raw.bucketName as string,
    publicRead: raw.publicRead as boolean,
    pathStyle: raw.pathStyle as boolean,
    publicBaseUrl: raw.publicBaseUrl as string,
    presignExpireMinutes: raw.presignExpireMinutes as number,
  } as ActiveStorage
}

/** 测试弹窗里尚未保存的配置（secretKey 留空回填库内已存密钥） */
export function testStorageConfig(data: StorageConfig) {
  return request<{ ok: boolean; message?: string; latencyMs?: number }>({
    url: '/system/storage/test-config',
    method: 'post',
    data,
  }).then((r) => ({ success: r.ok, message: r.message, latencyMs: r.latencyMs }))
}

export function addStorage(data: StorageConfig) {
  // friend 语义 active → 后端实体字段 isActive
  return request<void>({
    url: '/system/storage',
    method: 'post',
    data: { ...data, isActive: data.active },
  })
}

export function updateStorage(data: StorageConfig) {
  return request<void>({
    url: '/system/storage',
    method: 'put',
    data: { ...data, isActive: data.active },
  })
}

export function deleteStorage(storageId: number) {
  return request<void>({
    url: `/system/storage/${storageId}`,
    method: 'delete',
  })
}

export function activateStorage(storageId: number) {
  return request<void>({
    url: `/system/storage/${storageId}/active`,
    method: 'put',
  })
}

export function testStorage(storageId: number): Promise<StorageTestResult> {
  return request<{ ok: boolean; message?: string; latencyMs?: number }>({
    url: `/system/storage/${storageId}/test`,
    method: 'post',
  }).then((r) => ({ success: r.ok, message: r.message, latencyMs: r.latencyMs }))
}
