import { adminRequest } from './client';

export type VaultMeta = { kdfSalt: string; verifyCipher: string; verifyNonce: string };

export type VaultAccountCipher = {
  id?: number;
  entryType: string; // PASSWORD / SECRET_KEY
  roleLabel?: string;
  encryptedUsername?: string | null;
  encryptedSecret: string;
  encryptedNote?: string | null;
  nonce: string;
  sortOrder?: number;
};

export type VaultItemPayload = {
  id?: number;
  title: string;
  url?: string;
  tags?: string;
  sortOrder?: number;
  remark?: string;
  accounts: VaultAccountCipher[];
};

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
