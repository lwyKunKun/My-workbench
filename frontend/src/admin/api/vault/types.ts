/** 类型声明（vault）—— 与请求函数分离；请求见 index.ts */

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
