/**
 * 密码箱纯 JS 加密内核（零知识设计，对齐 personal-work vault-crypto）
 *
 * 安全约束:
 * - 严禁 window.crypto.subtle：内网 HTTP 下浏览器会禁用，
 *   加密原语全部来自 @noble/ciphers / @noble/hashes 纯 JS 实现。
 * - 主密码与派生密钥只存在于调用方内存，绝不随请求发送；
 *   后端仅存密文与盐/校验密文。
 * - 同一条目共用一个随机记录 nonce，三个字段按字段序号派生互异子 nonce。
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'
import { pbkdf2 } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { randomBytes } from '@noble/hashes/utils.js'

/** 初始化时加密上送、解锁时解密比对的固定校验文本 */
export const VAULT_VERIFY_TEXT = 'pw-vault-verify-v1'

/** PBKDF2-SHA256 迭代次数：纯 JS 下约 1~3s */
export const PBKDF2_ITERATIONS = 310_000

export const SALT_BYTES = 16
export const NONCE_BYTES = 24
export const KEY_BYTES = 32

const FIELD_USERNAME = 0
const FIELD_SECRET = 1
const FIELD_NOTE = 2

export interface VaultEntryPlain {
  username: string
  secret: string
  note: string
}

export interface VaultEntryCipher {
  nonce: string
  encryptedUsername?: string | null
  encryptedSecret: string
  encryptedNote?: string | null
}

// ------ 编码 ------

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

/** 纯 JS PBKDF2 同步阻塞约 1~3s，先让出一帧渲染加载态 */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0))
    } else {
      setTimeout(resolve, 0)
    }
  })
}

// ------ 密钥派生 ------

export function generateSalt(): string {
  return bytesToBase64(randomBytes(SALT_BYTES))
}

export async function deriveMasterKey(
  password: string,
  saltBase64: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const salt = base64ToBytes(saltBase64)
  if (salt.length !== SALT_BYTES) throw new Error('kdf_salt 长度不合法')
  const passwordBytes = new TextEncoder().encode(password.normalize('NFKC'))
  await nextFrame()
  return pbkdf2(sha256, passwordBytes, salt, { c: iterations, dkLen: KEY_BYTES })
}

// ------ 字段加解密 ------

function deriveFieldNonce(nonce: Uint8Array, fieldTag: number): Uint8Array {
  const sub = nonce.slice()
  sub[0] = fieldTag
  return sub
}

function encryptField(key: Uint8Array, nonce: Uint8Array, fieldTag: number, plaintext: string): string {
  const cipher = xchacha20poly1305(key, deriveFieldNonce(nonce, fieldTag))
  return bytesToBase64(cipher.encrypt(new TextEncoder().encode(plaintext)))
}

function decryptField(key: Uint8Array, nonce: Uint8Array, fieldTag: number, cipherBase64: string): string {
  const cipher = xchacha20poly1305(key, deriveFieldNonce(nonce, fieldTag))
  return new TextDecoder().decode(cipher.decrypt(base64ToBytes(cipherBase64)))
}

// ------ 条目加解密 ------

export function encryptEntry(key: Uint8Array, plain: VaultEntryPlain): VaultEntryCipher {
  const nonce = randomBytes(NONCE_BYTES)
  return {
    nonce: bytesToBase64(nonce),
    encryptedUsername: plain.username ? encryptField(key, nonce, FIELD_USERNAME, plain.username) : null,
    encryptedSecret: encryptField(key, nonce, FIELD_SECRET, plain.secret),
    encryptedNote: plain.note ? encryptField(key, nonce, FIELD_NOTE, plain.note) : null,
  }
}

export function decryptEntry(key: Uint8Array, cipher: VaultEntryCipher): VaultEntryPlain {
  const nonce = base64ToBytes(cipher.nonce)
  return {
    username: cipher.encryptedUsername
      ? decryptField(key, nonce, FIELD_USERNAME, cipher.encryptedUsername)
      : '',
    secret: decryptField(key, nonce, FIELD_SECRET, cipher.encryptedSecret),
    note: cipher.encryptedNote ? decryptField(key, nonce, FIELD_NOTE, cipher.encryptedNote) : '',
  }
}

// ------ 校验 ------

export function encryptVerifyText(key: Uint8Array): { verifyCipher: string; verifyNonce: string } {
  const nonce = randomBytes(NONCE_BYTES)
  return {
    verifyNonce: bytesToBase64(nonce),
    verifyCipher: encryptField(key, nonce, FIELD_SECRET, VAULT_VERIFY_TEXT),
  }
}

export function verifyMasterKey(
  key: Uint8Array,
  meta: { verifyCipher: string; verifyNonce: string }
): boolean {
  try {
    const nonce = base64ToBytes(meta.verifyNonce)
    return decryptField(key, nonce, FIELD_SECRET, meta.verifyCipher) === VAULT_VERIFY_TEXT
  } catch {
    return false
  }
}
