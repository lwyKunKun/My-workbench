import type { VaultMeta, VaultItemPayload } from './types';
import { adminRequest } from '../client';




export function getVaultMeta() {
  return adminRequest<VaultMeta | null>('/vault/meta');
}

export function initVaultMeta(meta: VaultMeta) {
  return adminRequest<void>('/vault/meta', { method: 'POST', body: JSON.stringify(meta) });
}

export function listVaultItems() {
  return adminRequest<VaultItemPayload[]>('/vault/items');
}

export function addVaultItem(data: VaultItemPayload) {
  return adminRequest<void>('/vault/item', { method: 'POST', body: JSON.stringify(data) });
}

export function updateVaultItem(data: VaultItemPayload) {
  return adminRequest<void>('/vault/item', { method: 'PUT', body: JSON.stringify(data) });
}

export function deleteVaultItems(ids: number[]) {
  return adminRequest<void>(`/vault/item/${ids.join(',')}`, { method: 'DELETE' });
}

export * from './types';
