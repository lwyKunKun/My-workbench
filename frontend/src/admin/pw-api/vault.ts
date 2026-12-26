import { request } from '@/admin/pw-api/client'

/**
 * 密码箱 API(零知识:所有敏感字段均为前端加密后的 Base64 密文)
 */

/** 保险箱元信息(未初始化时接口返回 null) */
export interface VaultMetaStatus {
  id?: number
  userId?: number
  kdfSalt: string
  verifyCipher: string
  verifyNonce: string
}

export type VaultEntryType = 'PASSWORD' | 'SECRET_KEY'

/** 凭证明细(密文形态) */
export interface VaultAccountCipher {
  id?: number
  itemId?: number
  entryType: VaultEntryType
  roleLabel?: string
  encryptedUsername?: string | null
  encryptedSecret: string
  encryptedNote?: string | null
  nonce: string
  sortOrder?: number
}

/** 凭证分组 + 明细(密文形态) */
export interface VaultItemWithAccounts {
  id?: number
  userId?: number
  title: string
  url?: string
  tags?: string
  sortOrder?: number
  createTime?: string
  updateTime?: string
  accounts?: VaultAccountCipher[]
}

/** 保险箱状态与校验材料;data 为 null 表示未初始化 */
export function getVaultMeta() {
  return request<VaultMetaStatus | null>({ url: '/vault/meta', method: 'get' })
}

/** 初始化保险箱(盐 + 校验密文) */
export function initVaultMeta(data: {
  kdfSalt: string
  verifyCipher: string
  verifyNonce: string
}) {
  return request<VaultMetaStatus>({ url: '/vault/meta', method: 'post', data })
}

/** 全量加密凭证列表 */
export function listVaultItems() {
  return request<VaultItemWithAccounts[]>({ url: '/vault/items', method: 'get' })
}

/** 新增凭证分组(含明细密文) */
export function createVaultItem(data: VaultItemWithAccounts) {
  return request<void>({ url: '/vault/item', method: 'post', data })
}

/** 更新凭证分组(明细全量同步) */
export function updateVaultItem(data: VaultItemWithAccounts) {
  return request<void>({ url: '/vault/item', method: 'put', data })
}

/** 批量删除凭证分组 */
export function deleteVaultItems(ids: number[]) {
  return request<void>({
    url: `/vault/item/${ids.join(',')}`,
    method: 'delete',
  })
}
