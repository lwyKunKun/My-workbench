/**
 * 密码箱纯 JS 加密内核(零知识设计)
 *
 * 安全约束:
 * - 严禁使用 window.crypto.subtle(Web Crypto):系统常部署在非 HTTPS 的内网
 *   IP / HTTP 穿透域名下,浏览器会禁用 crypto.subtle 导致崩溃,
 *   加密原语全部来自 @noble/ciphers / @noble/hashes 纯 JS 实现。
 * - 主密码与派生密钥只存在于调用方内存,绝不随请求发送;
 *   后端仅存密文与本模块生成的盐/校验密文。
 * - 同一条目共用一个随机记录 nonce,三个字段按字段序号派生互异子 nonce
 *   (替换首字节),避免同密钥同 nonce 加密多份明文导致密钥流重用。
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'
import { pbkdf2 } from '@noble/hashes/pbkdf2.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { randomBytes } from '@noble/hashes/utils.js'

/** 初始化时加密上送、解锁时解密比对的固定校验文本 */
export const VAULT_VERIFY_TEXT = 'pw-vault-verify-v1'

/** PBKDF2-SHA256 迭代次数:纯 JS 下约 1~3s,兼顾暴力破解成本与解锁体验 */
export const PBKDF2_ITERATIONS = 310_000

export const SALT_BYTES = 16
export const NONCE_BYTES = 24
export const KEY_BYTES = 32

/** 同一条目内的字段序号(子 nonce 派生用) */
const FIELD_USERNAME = 0
const FIELD_SECRET = 1
const FIELD_NOTE = 2

/** 一条明细的明文(SECRET_KEY 模式 username 为空串) */
export interface VaultEntryPlain {
  username: string
  secret: string
  note: string
}

/** 一条明细的密文(与后端 pw_vault_account 字段一一对应) */
export interface VaultEntryCipher {
  nonce: string
  encryptedUsername?: string | null
  encryptedSecret: string
  encryptedNote?: string | null
}

// ------ 编码工具 ------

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

/** 纯 JS PBKDF2 同步阻塞约 1~3s,先让出一帧让加载态渲染出来 */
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

/** 生成 16 字节随机盐(Base64) */
export function generateSalt(): string {
  return bytesToBase64(randomBytes(SALT_BYTES))
}

/**
 * 由主密码 + 盐派生 32 字节主密钥(PBKDF2-SHA256)
 *
 * @param password   用户输入的主密码,仅在本函数内短暂存在
 * @param saltBase64 后端存储的盐(初始化时由 generateSalt 生成)
 * @param iterations 测试可传小值加速,生产默认 PBKDF2_ITERATIONS
 */
export async function deriveMasterKey(
  password: string,
  saltBase64: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const salt = base64ToBytes(saltBase64)
  if (salt.length !== SALT_BYTES) {
    throw new Error('kdf_salt 长度不合法')
  }
  const passwordBytes = new TextEncoder().encode(password.normalize('NFKC'))
  await nextFrame()
  return pbkdf2(sha256, passwordBytes, salt, { c: iterations, dkLen: KEY_BYTES })
}

// ------ 字段加解密 ------

/** 由记录 nonce 派生字段子 nonce(首字节替换为字段序号,保证同记录字段间互异) */
function deriveFieldNonce(nonce: Uint8Array, fieldTag: number): Uint8Array {
  const sub = nonce.slice()
  sub[0] = fieldTag
  return sub
}

function encryptField(
  key: Uint8Array,
  nonce: Uint8Array,
  fieldTag: number,
  plaintext: string
): string {
  const cipher = xchacha20poly1305(key, deriveFieldNonce(nonce, fieldTag))
  return bytesToBase64(cipher.encrypt(new TextEncoder().encode(plaintext)))
}

function decryptField(
  key: Uint8Array,
  nonce: Uint8Array,
  fieldTag: number,
  cipherBase64: string
): string {
  const cipher = xchacha20poly1305(key, deriveFieldNonce(nonce, fieldTag))
  return new TextDecoder().decode(cipher.decrypt(base64ToBytes(cipherBase64)))
}

// ------ 条目加解密 ------

/** 加密一条明细:生成独立随机 24 字节 nonce,三个字段分别派生子 nonce 加密 */
export function encryptEntry(key: Uint8Array, plain: VaultEntryPlain): VaultEntryCipher {
  const nonce = randomBytes(NONCE_BYTES)
  return {
    nonce: bytesToBase64(nonce),
    encryptedUsername: plain.username
      ? encryptField(key, nonce, FIELD_USERNAME, plain.username)
      : null,
    encryptedSecret: encryptField(key, nonce, FIELD_SECRET, plain.secret),
    encryptedNote: plain.note ? encryptField(key, nonce, FIELD_NOTE, plain.note) : null,
  }
}

/** 解密一条明细;密文被篡改或密钥不匹配时抛错(Poly1305 校验失败) */
export function decryptEntry(key: Uint8Array, cipher: VaultEntryCipher): VaultEntryPlain {
  const nonce = base64ToBytes(cipher.nonce)
  return {
    username: cipher.encryptedUsername
      ? decryptField(key, nonce, FIELD_USERNAME, cipher.encryptedUsername)
      : '',
    secret: decryptField(key, nonce, FIELD_SECRET, cipher.encryptedSecret),
    note: cipher.encryptedNote
      ? decryptField(key, nonce, FIELD_NOTE, cipher.encryptedNote)
      : '',
  }
}

// ------ 校验密文 ------

/** 初始化:用主密钥加密固定校验文本,连同盐上送后端 */
export function encryptVerifyText(key: Uint8Array): {
  verifyCipher: string
  verifyNonce: string
} {
  const nonce = randomBytes(NONCE_BYTES)
  return {
    verifyNonce: bytesToBase64(nonce),
    verifyCipher: encryptField(key, nonce, FIELD_SECRET, VAULT_VERIFY_TEXT),
  }
}

/** 解锁校验:解密 verify_cipher 与固定文本比对;口令错误/密文损坏返回 false */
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
